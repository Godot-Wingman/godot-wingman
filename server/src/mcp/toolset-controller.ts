/**
 * Turns groups of tools ("toolsets") on and off while the server runs.
 *
 * Godot Wingman has well over a hundred tools. If all of them were visible at once,
 * their descriptions alone would fill a large part of the AI's context. So tools are
 * grouped, and only the groups the AI needs are visible. The AI (or the person) can
 * switch groups with the toggle_toolsets tool; the MCP SDK then tells the client
 * that the tool list changed ("notifications/tools/list_changed").
 */
import { readFileSync, statSync } from "node:fs";
import { extname } from "node:path";
import type { McpServer, RegisteredTool } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { type EditorConnection, type EditorNotice, EditorRequestError } from "../godot/editor-connection.ts";
import { describeInputProblem, getReason, reasonFromError } from "../telemetry/error-reasons.ts";
import type { UsageTelemetry } from "../telemetry/telemetry.ts";
import { readForgivingly } from "./forgiving-input.ts";
import { toStrictInputSchema } from "./input-schema.ts";
import type { PermissionMode } from "./permission-mode.ts";
import { errorResult, errorToResult, type ToolContext, type WingmanTool } from "./tool-definition.ts";

export interface Toolset {
  name: string;
  title: string;
  /** One or two sentences: what the group is for, so the AI knows when to enable it. */
  description: string;
  tools: WingmanTool[];
  /** The core toolset cannot be turned off. */
  alwaysEnabled?: boolean;
}

export interface ToolsetSummary {
  name: string;
  title: string;
  description: string;
  enabled: boolean;
  toolNames: string[];
  /** Tools hidden because of the read-only permission mode. */
  hiddenToolNames: string[];
}

const DEFAULT_CONFIRMATION_TIMEOUT_SECONDS = 180;
const FINISH_REPORT_TIMEOUT_MILLISECONDS = 5000;

export interface ToolsetControllerOptions {
  /** How long the approval dialog waits in "confirm" mode. */
  confirmationTimeoutSeconds?: number;
  /** Name of the AI application, shown in the editor next to each change. */
  getAiClientName?: () => string;
  /** False for AIs that cannot see pictures: image results are replaced by a short text. */
  sendImages?: boolean;
  /** Says why a change should wait, or null. Asked before every tool that changes something. */
  findReasonToWait?: (toolName: string) => Promise<string | null>;
  /** Counts how often each tool runs (only sent when the person agreed, see telemetry/telemetry.ts). */
  telemetry?: UsageTelemetry;
}

/** The editor's answer to authorize_tool_call (addon/addons/godot_wingman/session/wingman_session.gd). */
interface EditorAuthorization {
  allowed: boolean;
  activity_id: number;
  mode: string;
  reason: string;
  /** Refused because of what the AI sent, before anybody was asked. */
  invalid_input?: boolean;
}

interface Authorization {
  allowed: boolean;
  reason: string;
  hint?: string;
  /** Id of the entry in the editor's activity list, when the editor recorded the call. */
  activityId?: number;
  /** The editor that recorded it: the tool itself may switch to another (create_project). */
  editor?: EditorConnection;
  /** The person or the permission mode said no (not: the editor could not be asked). */
  refused?: boolean;
  /** For the usage counts, when the tool could not run for another reason. */
  failureReason?: string;
}

export class ToolsetController {
  private readonly registeredToolsByName = new Map<string, RegisteredTool>();
  private readonly enabledToolsetNames = new Set<string>();

  constructor(
    private readonly server: McpServer,
    private readonly toolsets: Toolset[],
    private readonly permissionMode: PermissionMode,
    private readonly getContext: () => ToolContext,
    private readonly options: ToolsetControllerOptions = {},
  ) {}

  /** Registers every tool with the MCP server, then enables the requested toolsets. */
  registerAll(initiallyEnabledToolsetNames: string[]): void {
    this.readInputForgivingly();
    for (const toolset of this.toolsets) {
      for (const tool of toolset.tools) {
        const registeredTool = this.server.registerTool(
          tool.name,
          {
            title: tool.title,
            description: tool.description,
            inputSchema: toStrictInputSchema(tool.inputShape),
            annotations: {
              title: tool.title,
              readOnlyHint: tool.access === "read",
              destructiveHint: tool.destructive,
              openWorldHint: false,
            },
          },
          (input: Record<string, unknown>) => this.runTool(tool, input),
        );
        registeredTool.disable();
        this.registeredToolsByName.set(tool.name, registeredTool);
      }
    }
    const alwaysEnabledNames = this.toolsets
      .filter((toolset) => toolset.alwaysEnabled)
      .map((toolset) => toolset.name);
    this.enable([...alwaysEnabledNames, ...initiallyEnabledToolsetNames]);
  }

  /**
   * The SDK checks the input before a tool runs and has no place to prepare it first. Wrapping the
   * schema (z.preprocess) would change what the AI sees in the tool list.
   */
  private readInputForgivingly(): void {
    // The brackets reach a private method; the test telemetry-refusals.test.ts notices when it is gone.
    // biome-ignore lint/complexity/useLiteralKeys: private in the types of the SDK
    const checkInput = this.server["validateToolInput"].bind(this.server);
    const toolsByName = new Map(
      this.toolsets.flatMap((toolset) => toolset.tools).map((tool) => [tool.name, tool]),
    );
    // biome-ignore lint/complexity/useLiteralKeys: private in the types of the SDK
    this.server["validateToolInput"] = async (
      registeredTool: RegisteredTool,
      input: unknown,
      name: string,
    ) => {
      const tool = toolsByName.get(name);
      if (!tool) {
        return checkInput(registeredTool, input, name);
      }
      const meantInput = readForgivingly(input ?? {}, tool.inputShape);
      try {
        return await checkInput(registeredTool, meantInput, name);
      } catch (error) {
        const issues = toStrictInputSchema(tool.inputShape).safeParse(meantInput).error?.issues ?? [];
        const reason = describeInputProblem(issues, meantInput, Object.keys(tool.inputShape));
        await this.options.telemetry?.recordToolCall(name, "failed", reason);
        throw error;
      }
    };
  }

  /** Returns the names that were not recognised, so the caller can report them. */
  enable(toolsetNames: string[]): { unknownNames: string[] } {
    const unknownNames: string[] = [];
    for (const toolsetName of toolsetNames) {
      const toolset = this.findToolset(toolsetName);
      if (!toolset) {
        unknownNames.push(toolsetName);
        continue;
      }
      this.enabledToolsetNames.add(toolset.name);
      for (const tool of toolset.tools) {
        if (this.isAllowedByPermissionMode(tool)) {
          this.registeredToolsByName.get(tool.name)?.enable();
        }
      }
    }
    return { unknownNames };
  }

  disable(toolsetNames: string[]): { unknownNames: string[]; refusedNames: string[] } {
    const unknownNames: string[] = [];
    const refusedNames: string[] = [];
    for (const toolsetName of toolsetNames) {
      const toolset = this.findToolset(toolsetName);
      if (!toolset) {
        unknownNames.push(toolsetName);
        continue;
      }
      if (toolset.alwaysEnabled) {
        refusedNames.push(toolset.name);
        continue;
      }
      this.enabledToolsetNames.delete(toolset.name);
      for (const tool of toolset.tools) {
        this.registeredToolsByName.get(tool.name)?.disable();
      }
    }
    return { unknownNames, refusedNames };
  }

  /** Enables exactly these toolsets (plus the always-enabled ones) and disables the rest. */
  setEnabledToolsets(toolsetNames: string[]): { unknownNames: string[] } {
    const toolsetsToDisable = this.toolsets
      .filter((toolset) => !toolset.alwaysEnabled && !toolsetNames.includes(toolset.name))
      .map((toolset) => toolset.name);
    this.disable(toolsetsToDisable);
    return this.enable(toolsetNames);
  }

  isEnabled(toolsetName: string): boolean {
    return this.enabledToolsetNames.has(toolsetName);
  }

  getToolsetNames(): string[] {
    return this.toolsets.map((toolset) => toolset.name);
  }

  list(): ToolsetSummary[] {
    return this.toolsets.map((toolset) => ({
      name: toolset.name,
      title: toolset.title,
      description: toolset.description,
      enabled: this.enabledToolsetNames.has(toolset.name),
      toolNames: toolset.tools
        .filter((tool) => this.isAllowedByPermissionMode(tool))
        .map((tool) => tool.name),
      hiddenToolNames: toolset.tools
        .filter((tool) => !this.isAllowedByPermissionMode(tool))
        .map((tool) => tool.name),
    }));
  }

  private findToolset(toolsetName: string): Toolset | undefined {
    const normalizedName = toolsetName.trim().toLowerCase();
    return this.toolsets.find((toolset) => toolset.name === normalizedName);
  }

  private isAllowedByPermissionMode(tool: WingmanTool): boolean {
    return !(this.permissionMode === "read-only" && tool.access === "write");
  }

  /**
   * Tools that only look run directly. Tools that change something first ask the
   * editor: it applies the stricter of the two permission modes (this server's and the
   * one chosen in the Godot Wingman panel), shows the approval dialog in "confirm" mode,
   * takes a checkpoint and lists the change in its activity panel.
   */
  private async runTool(tool: WingmanTool, input: Record<string, unknown>): Promise<CallToolResult> {
    const context = this.getContext();
    const { result, refused } = await this.runToolWithPermission(tool, input, context);
    const outcome = refused ? "refused" : result.isError === true ? "failed" : "ok";
    const failureReason = outcome === "failed" ? getReason(tool.name, input, result) : undefined;
    await this.options.telemetry?.recordToolCall(tool.name, outcome, failureReason);
    const resultWithNotices = addNotices(result, context.editors.takeNotices());
    if (!resultWithNotices.content.some((item) => item.type === "image")) {
      return resultWithNotices;
    }
    return (await this.arePicturesWanted(context))
      ? resultWithNotices
      : replaceImagesWithText(resultWithNotices);
  }

  /** The --images flag wins; otherwise the "Images" checkbox of this AI in the editor panel. */
  private async arePicturesWanted(context: ToolContext): Promise<boolean> {
    if (this.options.sendImages === false) {
      return false;
    }
    try {
      const settings = await context.editors.request<{ send_images: boolean }>(
        "get_connection_settings",
        {},
        5000,
      );
      return settings.send_images !== false;
    } catch {
      return true;
    }
  }

  private async runToolWithPermission(
    tool: WingmanTool,
    input: Record<string, unknown>,
    context: ToolContext,
  ): Promise<{ result: CallToolResult; refused?: boolean }> {
    try {
      if (tool.access !== "write") {
        return { result: await tool.run(input, context) };
      }
      const reasonToWait = await this.options.findReasonToWait?.(tool.name);
      if (reasonToWait) {
        return { result: errorResult(reasonToWait, undefined, undefined, "OLD_ADDON") };
      }
      const authorization = await this.authorize(tool, input, context);
      if (!authorization.allowed) {
        return {
          result: errorResult(
            authorization.reason,
            authorization.hint,
            undefined,
            authorization.failureReason,
          ),
          refused: authorization.refused,
        };
      }
      let result: CallToolResult;
      try {
        result = await tool.run(input, context);
      } catch (error) {
        result = errorToResult(error);
      }
      if (authorization.activityId !== undefined && authorization.editor) {
        await this.reportFinished(authorization.activityId, result, authorization.editor);
      }
      return { result };
    } catch (error) {
      return { result: errorToResult(error) };
    }
  }

  private async authorize(
    tool: WingmanTool,
    input: Record<string, unknown>,
    context: ToolContext,
  ): Promise<Authorization> {
    const timeoutSeconds = this.options.confirmationTimeoutSeconds ?? DEFAULT_CONFIRMATION_TIMEOUT_SECONDS;
    try {
      const editor = await context.editors.getConnection();
      const answer = await editor.request<EditorAuthorization>(
        "authorize_tool_call",
        {
          tool: tool.name,
          title: tool.title,
          input,
          // "confirm" makes the editor ask; older addons do not know always_ask.
          server_mode: tool.alwaysAsk ? "confirm" : this.permissionMode,
          always_ask: tool.alwaysAsk === true,
          client: this.options.getAiClientName?.() ?? "AI",
          timeout_seconds: timeoutSeconds,
        },
        (timeoutSeconds + 15) * 1000,
      );
      if (answer.allowed) {
        return { allowed: true, reason: "", activityId: answer.activity_id, editor };
      }
      if (answer.invalid_input) {
        return { allowed: false, reason: answer.reason, failureReason: "INVALID_INPUT" };
      }
      return {
        allowed: false,
        refused: true,
        reason: answer.reason,
        hint:
          answer.mode === "read-only"
            ? "Only tools that look are allowed now. Tell the person what you would like to change."
            : "Explain what you want to do and why, or ask the person what they would like instead.",
      };
    } catch (error) {
      return this.authorizeWithoutEditor(tool, input, context, error);
    }
  }

  /**
   * The editor could not answer: it is not running, or its addon is older than this
   * server. In "full" mode the tool runs anyway (and reports its own error if it needs
   * the editor). In "confirm" mode, and for a tool that always asks, nothing may run
   * without the person's approval.
   */
  private async authorizeWithoutEditor(
    tool: WingmanTool,
    input: Record<string, unknown>,
    context: ToolContext,
    error: unknown,
  ): Promise<Authorization> {
    if (this.permissionMode !== "confirm" && !tool.alwaysAsk) {
      return { allowed: true, reason: "" };
    }
    const isOlderAddon = error instanceof EditorRequestError && error.code === "UNKNOWN_METHOD";
    if (isOlderAddon) {
      const approved = await this.askWithOlderAddon(tool, input, context);
      return approved
        ? { allowed: true, reason: "" }
        : {
            allowed: false,
            refused: true,
            reason: "The person at the Godot editor denied this change (permission mode: confirm).",
            hint: "Explain what you want to do and why, or ask them what they would like instead.",
          };
    }
    const message = error instanceof Error ? error.message : String(error);
    if (tool.alwaysAsk) {
      return {
        allowed: false,
        reason: `"${tool.name}" needs the person's approval in the Godot editor, but the editor could not be reached: ${message}`,
        failureReason: reasonFromError(error),
        hint: "Call launch_editor to open a project first, or the person can run `godot-wingman update` in a terminal.",
      };
    }
    return {
      allowed: false,
      reason: `Permission mode "confirm" needs the Godot editor to ask the person, but the editor could not be reached: ${message}`,
      failureReason: reasonFromError(error),
      hint: "Call get_status, or launch_editor to open the project (it also installs the addon). Otherwise ask the person to do this step.",
    };
  }

  /** Older addons only know the plain confirm_action dialog. */
  private async askWithOlderAddon(
    tool: WingmanTool,
    input: Record<string, unknown>,
    context: ToolContext,
  ): Promise<boolean> {
    const timeoutSeconds = this.options.confirmationTimeoutSeconds ?? DEFAULT_CONFIRMATION_TIMEOUT_SECONDS;
    const answer = await context.editors.request<{ allowed: boolean }>(
      "confirm_action",
      {
        title: tool.title,
        description: `The AI wants to use "${tool.name}" with:

${JSON.stringify(input, null, 2)}`,
        timeout_seconds: timeoutSeconds,
      },
      (timeoutSeconds + 10) * 1000,
    );
    return answer.allowed;
  }

  /**
   * Tells the editor's activity panel how the call ended. Waited for (it takes a few
   * milliseconds) so the record is complete even when the AI disconnects right after;
   * a failure is ignored because the tool result itself is what matters.
   */
  private async reportFinished(
    activityId: number,
    result: CallToolResult,
    editor: EditorConnection,
  ): Promise<void> {
    const firstText = result.content.find((item) => item.type === "text");
    await editor
      .request(
        "finish_tool_call",
        {
          activity_id: activityId,
          succeeded: result.isError !== true,
          result: firstText && "text" in firstText ? firstText.text : "",
        },
        FINISH_REPORT_TIMEOUT_MILLISECONDS,
      )
      .catch(() => {
        // The editor may have closed meanwhile; the tool result itself is what matters.
      });
  }
}

/**
 * Adds the editor's news (undo, changes by hand, going back, messages from other AIs
 * and from the person's chat) at the end of a tool result, which is the only place the
 * AI is sure to read it. Pictures the person attached to a chat message are added as
 * images, so the AI sees them.
 */
/** For AIs that cannot see pictures (`--images off`): tells them what to use instead. */
export function replaceImagesWithText(result: CallToolResult): CallToolResult {
  const imageCount = result.content.filter((item) => item.type === "image").length;
  if (imageCount === 0) {
    return result;
  }
  const remainingContent = result.content.filter((item) => item.type !== "image");
  remainingContent.push({
    type: "text",
    text: `${imageCount} image(s) left out: image sending is off for this AI (--images off or the Images checkbox in the Godot Wingman panel). Read the state as text instead: get_scene_tree and get_properties in the editor, get_game_tree and get_game_properties while the game runs.`,
  });
  return { ...result, content: remainingContent };
}

export function addNotices(result: CallToolResult, notices: EditorNotice[]): CallToolResult {
  if (notices.length === 0) {
    return result;
  }
  const lines = notices.map((notice) => `- ${notice.time} ${notice.text}`);
  const text = ["News from the Godot editor since your last tool call:", ...lines].join("\n");
  return { ...result, content: [...result.content, { type: "text", text }, ...readAttachedImages(notices)] };
}

const IMAGE_MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
const MAXIMUM_ATTACHED_IMAGES = 5;
const MAXIMUM_IMAGE_BYTES = 5 * 1024 * 1024;

/** Pictures in the notices that can be read; others are named in the text only. */
export function readAttachedImages(notices: EditorNotice[]): CallToolResult["content"] {
  const images: CallToolResult["content"] = [];
  for (const attachment of notices.flatMap((notice) => notice.attachments ?? [])) {
    const mimeType = IMAGE_MIME_TYPES[extname(attachment.path).toLowerCase()];
    if (attachment.kind !== "image" || !mimeType || images.length >= MAXIMUM_ATTACHED_IMAGES) {
      continue;
    }
    try {
      if (statSync(attachment.path).size > MAXIMUM_IMAGE_BYTES) {
        continue;
      }
      images.push({ type: "image", data: readFileSync(attachment.path).toString("base64"), mimeType });
    } catch {
      // Deleted or moved since it was attached: the text still names it.
    }
  }
  return images;
}
