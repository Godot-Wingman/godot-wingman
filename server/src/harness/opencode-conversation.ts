/**
 * A conversation of Wingman AI: OpenCode running as a server next to the Godot project.
 *
 * There is one place that asks the person:
 * - The Godot tools come from Wingman's own MCP server, so the panel's permission mode for that
 *   connection applies to them, as for any other AI.
 * - OpenCode's own tools (files, shell) ask through OpenCode. This class answers by the current mode,
 *   so a change of mode takes effect at once, also in the middle of a turn.
 */

import { PRODUCT_NAME } from "../product.ts";
import type {
  HarnessConversation,
  HarnessConversationOptions,
  HarnessEvent,
  HarnessModel,
  HarnessPermissionMode,
} from "./harness-types.ts";
import { OpenCodeEventTranslator, type OpenCodeQuestion } from "./opencode-events.ts";
import { type ConnectOpenCode, type OpenCodeConnection, startOpenCodeServer } from "./opencode-server.ts";

export const DEFAULT_OPENCODE_MODEL = "opencode/deepseek-v4.1-flash-free";
/** The name Wingman AI's Godot connection carries, so the panel can tell it from the person's own apps. */
export const WINGMAN_AI_APP_NAME = "wingman-ai";

const MCP_SERVER_NAME = "godot_wingman";
/**
 * So that any Godot Wingman started under Wingman AI counts as Wingman AI, also one the person has in
 * their own OpenCode settings under another name.
 */
const SERVER_ENVIRONMENT = { GODOT_WINGMAN_APP_NAME: WINGMAN_AI_APP_NAME, GODOT_WINGMAN_BILLING: "api" };
/** Chat tools of the panel's "My apps" tab: Wingman AI has its own chat and must not wait in theirs. */
const UNUSED_WINGMAN_TOOLS = ["wait_for_person_message", "reply_to_person"];
const SESSION_RULES = [
  { permission: "edit", pattern: "*", action: "ask" },
  { permission: "bash", pattern: "*", action: "ask" },
  { permission: "external_directory", pattern: "*", action: "ask" },
  // A question of the AI would have no window to appear in, and the turn would hang.
  { permission: "question", pattern: "*", action: "deny" },
];

export function openCodeConfiguration(wingmanServerCommand: string[]): Record<string, unknown> {
  return {
    mcp: {
      [MCP_SERVER_NAME]: { type: "local", command: wingmanServerCommand, environment: SERVER_ENVIRONMENT },
      // The entry `godot-wingman setup` or the person wrote into their own OpenCode settings:
      // a second copy of every Godot tool, which the panel's mode for Wingman AI would not cover.
      [PRODUCT_NAME]: { type: "local", command: wingmanServerCommand, enabled: false },
    },
    tools: Object.fromEntries(UNUSED_WINGMAN_TOOLS.map((tool) => [`${MCP_SERVER_NAME}_${tool}`, false])),
  };
}

interface Server {
  connection: OpenCodeConnection;
  sessionId: string;
  translator: OpenCodeEventTranslator;
}

export class OpenCodeConversation implements HarnessConversation {
  readonly backend = "opencode" as const;
  private mode: HarnessPermissionMode;
  private sessionId: string | undefined;
  private server: Promise<Server> | null = null;
  /** Set as soon as the program runs, so stop() can end it at once. */
  private connection: OpenCodeConnection | null = null;
  private isStopped = false;
  private isAnswering = false;
  /** Questions the person has not answered yet, by request id. */
  private readonly openQuestions = new Map<string, OpenCodeQuestion>();
  /** What the person chose "always" for, cleared when the mode changes. */
  private alwaysAllowed: { permission: string; pattern: string }[] = [];

  constructor(
    private readonly options: HarnessConversationOptions,
    private readonly onEvent: (event: HarnessEvent) => void,
    private readonly connect: ConnectOpenCode = startOpenCodeServer,
  ) {
    this.mode = options.mode ?? "full";
    this.sessionId = options.sessionId;
  }

  sendMessage(text: string): void {
    if (this.isAnswering) {
      this.onEvent({ kind: "error", message: "The AI is still answering the last message." });
      return;
    }
    this.isAnswering = true;
    void this.prompt(text).catch((error: unknown) =>
      this.fail(error instanceof Error ? error.message : String(error)),
    );
  }

  setMode(mode: HarnessPermissionMode): void {
    this.mode = mode;
    this.alwaysAllowed = [];
    if (mode === "confirm") {
      return;
    }
    for (const question of [...this.openQuestions.values()]) {
      this.reply(question.requestId, mode === "full" ? "once" : "reject");
    }
  }

  answerPermission(requestId: string, allowed: boolean, always = false): void {
    const question = this.openQuestions.get(requestId);
    if (!question) {
      return;
    }
    if (allowed && always) {
      for (const pattern of question.alwaysPatterns) {
        this.alwaysAllowed.push({ permission: question.permission, pattern });
      }
    }
    this.reply(requestId, allowed ? "once" : "reject");
  }

  abort(): void {
    void this.server?.then((server) =>
      server.connection.request("POST", `/session/${server.sessionId}/abort`),
    );
  }

  async listModels(): Promise<HarnessModel[]> {
    const server = await this.ensureServer();
    const response = await server.connection.request("GET", "/config/providers");
    const { providers = [] } = (response.data ?? {}) as {
      providers?: {
        id: string;
        name?: string;
        models?: Record<string, { name?: string; cost?: { input?: number; output?: number } }>;
      }[];
    };
    return providers.flatMap((provider) =>
      Object.entries(provider.models ?? {}).map(([modelId, model]) => ({
        id: `${provider.id}/${modelId}`,
        name: model.name ?? modelId,
        providerName: provider.name ?? provider.id,
        isFree: model.cost?.input === 0 && model.cost.output === 0,
      })),
    );
  }

  stop(): void {
    this.isStopped = true;
    this.isAnswering = false;
    this.openQuestions.clear();
    this.connection?.stop();
    this.connection = null;
    this.server = null;
  }

  private async prompt(text: string): Promise<void> {
    const server = await this.ensureServer();
    const model = this.options.model ?? DEFAULT_OPENCODE_MODEL;
    const slashIndex = model.indexOf("/");
    server.translator.startTurn();
    const response = await server.connection.request("POST", `/session/${server.sessionId}/prompt_async`, {
      model: { providerID: model.slice(0, slashIndex), modelID: model.slice(slashIndex + 1) },
      parts: [{ type: "text", text }],
    });
    if (response.status >= 300) {
      throw new Error(`OpenCode did not take the message (HTTP ${response.status}).`);
    }
  }

  private ensureServer(): Promise<Server> {
    this.server ??= this.startServer().catch((error: unknown) => {
      this.server = null;
      throw error;
    });
    return this.server;
  }

  private async startServer(): Promise<Server> {
    const connection = await this.connect({
      projectPath: this.options.projectPath,
      environment: {
        ...this.options.environment,
        ...SERVER_ENVIRONMENT,
        OPENCODE_CONFIG_CONTENT: JSON.stringify(openCodeConfiguration(this.options.wingmanServerCommand)),
      },
    });
    if (this.isStopped) {
      connection.stop();
      throw new Error("The conversation was stopped.");
    }
    this.connection = connection;
    try {
      await this.disconnectOtherMcpServers(connection);
      const sessionId = await this.openSession(connection);
      const translator = new OpenCodeEventTranslator(sessionId);
      connection.listen(
        (event) => this.handle(translator, event),
        (reason) => {
          this.server = null;
          connection.stop();
          if (this.isAnswering) {
            this.fail(reason);
          }
        },
      );
      return { connection, sessionId, translator };
    } catch (error) {
      connection.stop();
      throw error;
    }
  }

  /**
   * The person's own MCP servers are for their own OpenCode: their tools would change things
   * without Wingman AI ever asking.
   */
  private async disconnectOtherMcpServers(connection: OpenCodeConnection): Promise<void> {
    const response = await connection.request("GET", "/mcp");
    if (response.status !== 200 || typeof response.data !== "object" || response.data === null) {
      throw new Error(`OpenCode could not list its tool servers (HTTP ${response.status}).`);
    }
    for (const [name, server] of Object.entries(response.data as Record<string, { status?: string }>)) {
      if (name !== MCP_SERVER_NAME && server.status !== "disabled") {
        await connection.request("POST", `/mcp/${encodeURIComponent(name)}/disconnect`);
      }
    }
  }

  /** Continues the earlier session when OpenCode still has it, otherwise starts a new one. */
  private async openSession(connection: OpenCodeConnection): Promise<string> {
    if (this.sessionId) {
      const existing = await connection.request("GET", `/session/${this.sessionId}`);
      if (existing.status === 200) {
        this.onEvent({ kind: "session_started", sessionId: this.sessionId });
        return this.sessionId;
      }
    }
    const created = await connection.request("POST", "/session", { permission: SESSION_RULES });
    const sessionId = (created.data as { id?: string } | null)?.id;
    if (created.status >= 300 || !sessionId) {
      throw new Error(`OpenCode could not start a conversation (HTTP ${created.status}).`);
    }
    this.sessionId = sessionId;
    this.onEvent({ kind: "session_started", sessionId });
    return sessionId;
  }

  private handle(translator: OpenCodeEventTranslator, event: unknown): void {
    for (const translated of translator.translate(event)) {
      if (translated.kind === "question") {
        this.decide(translated);
        continue;
      }
      if (translated.kind === "turn_finished" || translated.kind === "error") {
        this.isAnswering = false;
        this.openQuestions.clear();
      }
      this.onEvent(translated);
    }
  }

  private decide(question: OpenCodeQuestion): void {
    this.openQuestions.set(question.requestId, question);
    if (this.mode === "full" || this.isAlwaysAllowed(question)) {
      this.reply(question.requestId, "once");
      return;
    }
    if (this.mode === "read-only") {
      this.reply(question.requestId, "reject");
      return;
    }
    this.onEvent({
      kind: "permission_request",
      requestId: question.requestId,
      toolName: question.permission,
      toolInput: { patterns: question.patterns, details: question.details },
    });
  }

  private isAlwaysAllowed(question: OpenCodeQuestion): boolean {
    return (
      question.patterns.length > 0 &&
      question.patterns.every((asked) =>
        this.alwaysAllowed.some(
          (rule) => rule.permission === question.permission && matchesWildcard(asked, rule.pattern),
        ),
      )
    );
  }

  private reply(requestId: string, answer: "once" | "reject"): void {
    this.openQuestions.delete(requestId);
    void this.server
      ?.then((server) =>
        server.connection.request("POST", `/permission/${requestId}/reply`, { reply: answer }),
      )
      .catch((error: unknown) => this.fail(String(error)));
  }

  private fail(message: string): void {
    if (this.isStopped) {
      return;
    }
    this.isAnswering = false;
    this.onEvent({ kind: "error", message });
  }
}

/** "git status *" covers "git status" and "git status --short"; "*" covers everything. */
export function matchesWildcard(text: string, pattern: string): boolean {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const withOptionalArguments = escaped.endsWith(" .*") ? `${escaped.slice(0, -3)}( .*)?` : escaped;
  return new RegExp(`^${withOptionalArguments}$`, "s").test(text);
}
