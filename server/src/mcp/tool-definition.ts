/**
 * How a tool is described in this project, plus helpers to build tool results.
 *
 * Every tool says what it may do (`access`), so the permission modes can hide or
 * guard it:
 * - "read":  only looks (scene tree, logs, screenshots, docs).
 * - "write": changes the project or the editor (can usually be undone with Ctrl+Z).
 * - "setup": only opens the editor (launch_editor); allowed in every mode because
 *            nothing else works without it.
 */
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { z } from "zod";
import type { Billing } from "../billing.ts";
import type { ApiDocumentation } from "../docs/api-documentation.ts";
import { EditorRequestError } from "../godot/editor-connection.ts";
import type { EditorManager } from "../godot/editor-manager.ts";
import { noteReason, reasonFromError } from "../telemetry/error-reasons.ts";
import type { PermissionMode } from "./permission-mode.ts";
import type { ToolsetController } from "./toolset-controller.ts";

export type ToolAccess = "read" | "write" | "setup";

/** Everything a tool may need while it runs. */
export interface ToolContext {
  editors: EditorManager;
  docs: ApiDocumentation;
  toolsets: ToolsetController;
  permissionMode: PermissionMode;
  /** How the person pays for their AI (billing.ts). */
  billing: Billing;
}

export interface WingmanTool {
  name: string;
  title: string;
  /** Written for the AI: when to use the tool, what it returns, an example. */
  description: string;
  inputShape: z.ZodRawShape;
  access: ToolAccess;
  /** Deletes or overwrites something in a way that may be hard to undo. */
  destructive: boolean;
  /** The person is asked in every permission mode, also with full access. */
  alwaysAsk?: boolean;
  run(input: Record<string, unknown>, context: ToolContext): Promise<CallToolResult>;
}

interface ToolDefinitionInput<Shape extends z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  inputShape: Shape;
  access: ToolAccess;
  destructive?: boolean;
  alwaysAsk?: boolean;
  run(input: z.infer<z.ZodObject<Shape>>, context: ToolContext): Promise<CallToolResult>;
}

/**
 * Defines a tool with a typed `run` function. The MCP SDK validates the input
 * against `inputShape` before `run` is called, which is why the cast below is safe.
 */
export function defineTool<Shape extends z.ZodRawShape>(definition: ToolDefinitionInput<Shape>): WingmanTool {
  return {
    ...definition,
    destructive: definition.destructive ?? false,
    run: (input, context) => definition.run(input as z.infer<z.ZodObject<Shape>>, context),
  };
}

export function textResult(text: string): CallToolResult {
  return { content: [{ type: "text", text }] };
}

/** Compact JSON: indentation would cost the AI tokens without adding information. */
export function jsonResult(value: unknown): CallToolResult {
  return textResult(JSON.stringify(value));
}

export function imageResult(base64Data: string, mimeType: string, caption?: string): CallToolResult {
  const content: CallToolResult["content"] = [{ type: "image", data: base64Data, mimeType }];
  if (caption) {
    content.push({ type: "text", text: caption });
  }
  return { content };
}

/** `reason`: a fixed code for the usage counts (telemetry/error-reasons.ts), never a name or a path. */
export function errorResult(
  message: string,
  hint?: string,
  details?: unknown,
  reason?: string,
): CallToolResult {
  const lines = [message];
  if (hint) {
    lines.push(`Hint: ${hint}`);
  }
  if (details !== undefined && details !== null && !(Array.isArray(details) && details.length === 0)) {
    lines.push(`Details: ${JSON.stringify(details)}`);
  }
  const result: CallToolResult = { content: [{ type: "text", text: lines.join("\n") }], isError: true };
  return reason === undefined ? result : noteReason(result, reason);
}

/** Turns any thrown error into a tool result the AI can learn from. */
export function errorToResult(error: unknown): CallToolResult {
  if (error instanceof EditorRequestError) {
    return errorResult(`[${error.code}] ${error.message}`, error.hint, error.details, reasonFromError(error));
  }
  if (error instanceof Error) {
    const hint = "hint" in error && typeof error.hint === "string" ? error.hint : undefined;
    return errorResult(error.message, hint, undefined, reasonFromError(error));
  }
  return errorResult(String(error));
}

/** Sends a request to the editor and returns the answer as JSON. */
export async function forwardToEditor(
  context: ToolContext,
  method: string,
  params: object = {},
  timeoutMilliseconds?: number,
): Promise<CallToolResult> {
  const result = await context.editors.request(method, params, timeoutMilliseconds);
  return jsonResult(result);
}

interface EditorToolDefinitionInput<Shape extends z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  inputShape: Shape;
  access: ToolAccess;
  destructive?: boolean;
  alwaysAsk?: boolean;
  /** Name of the request handler in the Godot addon. */
  editorMethod: string;
  timeoutSeconds?: number;
}

/**
 * Most tools only check their input and pass it on to the addon, which does the work
 * inside the editor. This builds such a tool without repeating the forwarding code.
 */
export function defineEditorTool<Shape extends z.ZodRawShape>(
  definition: EditorToolDefinitionInput<Shape>,
): WingmanTool {
  const timeoutMilliseconds = definition.timeoutSeconds ? definition.timeoutSeconds * 1000 : undefined;
  return defineTool({
    ...definition,
    run: (input, context) => forwardToEditor(context, definition.editorMethod, input, timeoutMilliseconds),
  });
}
