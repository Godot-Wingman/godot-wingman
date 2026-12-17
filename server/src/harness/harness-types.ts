/**
 * The common language of every AI backend of the Godot Wingman harness.
 *
 * A backend (Claude Code, Codex, OpenCode) is a program on the person's computer that talks to
 * a model and runs tools. Each one prints its own kind of events; a parser turns them into
 * the HarnessEvent values below, so the panel and the rest of Wingman never need to know which
 * backend is behind a conversation.
 */

export type HarnessBackendName = "claude" | "codex" | "opencode";

/** The same three modes as the panel: do everything, ask before changes, only look. */
export type HarnessPermissionMode = "full" | "confirm" | "read-only";

export interface HarnessModel {
  /** "provider/model", the value to start a conversation with. */
  id: string;
  name: string;
  providerName: string;
  isFree: boolean;
}

export type HarnessEvent =
  /** The backend named the conversation; keep the id to continue it later. */
  | { kind: "session_started"; sessionId: string }
  /** A piece of the AI's answer. */
  | { kind: "text"; text: string; partId?: string }
  /** The AI called a tool. */
  | {
      kind: "tool_call";
      toolName: string;
      status: "started" | "completed" | "failed";
      callId?: string;
      input?: unknown;
    }
  /** The backend asks the person whether a tool may run. Answer with HarnessConversation.answerPermission. */
  | { kind: "permission_request"; requestId: string; toolName: string; toolInput: unknown }
  /** The turn ended normally. */
  | { kind: "turn_finished"; usage: HarnessUsage }
  /** The turn ended with an error the person should see. */
  | { kind: "error"; message: string };

export interface HarnessUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  /** In US dollars when the backend reports it (list price, not what a subscription costs). */
  costInDollars: number | null;
}

export const EMPTY_USAGE: HarnessUsage = { inputTokens: null, outputTokens: null, costInDollars: null };

/** Lines of JSON text in, events out. One parser object per running backend process. */
export interface HarnessEventParser {
  parseLine(line: string): HarnessEvent[];
}

/** What a backend needs to start. */
export interface HarnessConversationOptions {
  /** Folder of the Godot project; the backend runs there. */
  projectPath: string;
  /** Continue an earlier conversation. */
  sessionId?: string;
  /** Backend specific model name, for example "opencode/deepseek-v4.1-flash-free". */
  model?: string;
  /**
   * True (the default): the backend may do everything it can, nothing is held back. The person can
   * still pick a stricter mode of the backend itself (plan, ask first...) in the panel.
   */
  fullAccess?: boolean;
  /** How to start the Wingman MCP server that gives the AI the Godot tools. */
  wingmanServerCommand: string[];
  /** How OpenCode's own tools are answered. Default: "full". */
  mode?: HarnessPermissionMode;
  /** Extra environment variables for the backend, for example the person's API key. */
  environment?: Record<string, string>;
}

export interface HarnessConversation {
  readonly backend: HarnessBackendName;
  /** Sends the person's message; events arrive through onEvent until a turn_finished or error event. */
  sendMessage(text: string): void;
  /** Answers a permission_request event. With "always", the same thing is not asked again. */
  answerPermission(requestId: string, allowed: boolean, always?: boolean): void;
  /** Only Wingman AI (OpenCode) has these three. */
  setMode?(mode: HarnessPermissionMode): void;
  /** Stops the current turn and keeps the conversation. */
  abort?(): void;
  listModels?(): Promise<HarnessModel[]>;
  /** Stops the current turn and everything the backend started. */
  stop(): void;
}
