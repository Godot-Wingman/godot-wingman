/**
 * The three backends, each started the way its own program wants:
 * - OpenCode and Codex start one program per message and continue the conversation by its id.
 * - Claude Code keeps one program running, so it keeps the conversation in memory and answers faster.
 * Nothing here limits what the AI may do: the person's own settings of each app stay in force.
 */
import { type HarnessProcess, startHarnessProcess } from "./harness-process.ts";
import type {
  HarnessBackendName,
  HarnessConversation,
  HarnessConversationOptions,
  HarnessEvent,
  HarnessEventParser,
} from "./harness-types.ts";
import { ClaudeEventParser } from "./parse-claude-events.ts";
import { CodexEventParser } from "./parse-codex-events.ts";
import { OpenCodeEventParser } from "./parse-opencode-events.ts";

export type HarnessEventHandler = (event: HarnessEvent) => void;

export function startHarnessConversation(
  backend: HarnessBackendName,
  options: HarnessConversationOptions,
  onEvent: HarnessEventHandler,
): HarnessConversation {
  switch (backend) {
    case "claude":
      return new ClaudeConversation(options, onEvent);
    case "codex":
      return new CodexConversation(options, onEvent);
    case "opencode":
      return new OpenCodeConversation(options, onEvent);
  }
}

const MCP_SERVER_NAME = "godot_wingman";

/** Shared by the backends that start one program per message. */
abstract class OneProgramPerMessageConversation implements HarnessConversation {
  abstract readonly backend: HarnessBackendName;
  protected sessionId: string | undefined;
  private currentProcess: HarnessProcess | null = null;

  constructor(
    protected readonly options: HarnessConversationOptions,
    private readonly onEvent: HarnessEventHandler,
  ) {
    this.sessionId = options.sessionId;
  }

  protected abstract buildCommand(text: string): string[];
  protected abstract buildEnvironment(): Record<string, string>;
  protected abstract createParser(): HarnessEventParser;

  sendMessage(text: string): void {
    if (this.currentProcess) {
      this.onEvent({ kind: "error", message: "The AI is still answering the last message." });
      return;
    }
    const parser = this.createParser();
    let hasFinished = false;
    this.currentProcess = startHarnessProcess({
      command: this.buildCommand(text),
      workingDirectory: this.options.projectPath,
      environment: this.buildEnvironment(),
      onStdoutLine: (line) => {
        for (const event of parser.parseLine(line)) {
          if (event.kind === "session_started") {
            this.sessionId = event.sessionId;
          }
          hasFinished ||= event.kind === "turn_finished" || event.kind === "error";
          this.onEvent(event);
        }
      },
      onExit: (exitCode, errorOutput) => {
        this.currentProcess = null;
        if (!hasFinished) {
          this.onEvent({
            kind: "error",
            message: errorOutput || `${this.backend} stopped without an answer (exit code ${exitCode}).`,
          });
        }
      },
    });
  }

  answerPermission(): void {
    // These backends decide permissions themselves while they run.
  }

  stop(): void {
    this.currentProcess?.kill();
  }
}

class OpenCodeConversation extends OneProgramPerMessageConversation {
  readonly backend = "opencode" as const;

  protected buildCommand(text: string): string[] {
    const command = ["opencode", "run", "--format", "json"];
    if (this.options.model) {
      command.push("-m", this.options.model);
    }
    if (this.sessionId) {
      command.push("-s", this.sessionId);
    }
    if (this.options.fullAccess ?? true) {
      command.push("--auto");
    }
    command.push(text);
    return command;
  }

  protected buildEnvironment(): Record<string, string> {
    return {
      OPENCODE_CONFIG_CONTENT: JSON.stringify({
        mcp: { [MCP_SERVER_NAME]: { type: "local", command: this.options.wingmanServerCommand } },
      }),
    };
  }

  protected createParser(): HarnessEventParser {
    return new OpenCodeEventParser();
  }
}

class CodexConversation extends OneProgramPerMessageConversation {
  readonly backend = "codex" as const;

  protected buildCommand(text: string): string[] {
    const [serverProgram = "", ...serverArguments] = this.options.wingmanServerCommand;
    const command = ["codex", "exec"];
    if (this.sessionId) {
      command.push("resume", this.sessionId);
    }
    command.push("--json", "--skip-git-repo-check");
    if (this.options.model) {
      command.push("-m", this.options.model);
    }
    if (!this.sessionId && (this.options.fullAccess ?? true)) {
      // The resume command has no sandbox option: a resumed conversation keeps the one it started with.
      command.push("-s", "danger-full-access");
    }
    // The values are written as TOML text; a JSON string is also a valid TOML string.
    command.push("-c", `mcp_servers.${MCP_SERVER_NAME}.command=${JSON.stringify(serverProgram)}`);
    command.push("-c", `mcp_servers.${MCP_SERVER_NAME}.args=${JSON.stringify(serverArguments)}`);
    command.push(text);
    return command;
  }

  protected buildEnvironment(): Record<string, string> {
    return {};
  }

  protected createParser(): HarnessEventParser {
    return new CodexEventParser();
  }
}

class ClaudeConversation implements HarnessConversation {
  readonly backend = "claude" as const;
  private process: HarnessProcess | null = null;
  private readonly parser = new ClaudeEventParser();
  /** What Claude wanted to run, by question id: the answer must hand the same input back. */
  private readonly questionInputs = new Map<string, unknown>();

  constructor(
    private readonly options: HarnessConversationOptions,
    private readonly onEvent: HarnessEventHandler,
  ) {}

  private startProcess(): HarnessProcess {
    const [serverProgram = "", ...serverArguments] = this.options.wingmanServerCommand;
    const command = [
      "claude",
      "-p",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
      "--permission-prompt-tool",
      "stdio",
      "--allow-dangerously-skip-permissions",
      "--mcp-config",
      JSON.stringify({
        mcpServers: { [MCP_SERVER_NAME]: { command: serverProgram, args: serverArguments } },
      }),
    ];
    if (this.options.fullAccess ?? true) {
      command.push("--permission-mode", "bypassPermissions");
    }
    if (this.options.model) {
      command.push("--model", this.options.model);
    }
    if (this.options.sessionId) {
      command.push("--resume", this.options.sessionId);
    }
    return startHarnessProcess({
      command,
      workingDirectory: this.options.projectPath,
      keepInputOpen: true,
      onStdoutLine: (line) => {
        for (const event of this.parser.parseLine(line)) {
          if (event.kind === "permission_request") {
            this.questionInputs.set(event.requestId, event.toolInput);
          }
          this.onEvent(event);
        }
      },
      onExit: (exitCode, errorOutput) => {
        this.process = null;
        this.onEvent({
          kind: "error",
          message:
            errorOutput || `Claude Code stopped (exit code ${exitCode}). Send a message to start it again.`,
        });
      },
    });
  }

  sendMessage(text: string): void {
    this.process ??= this.startProcess();
    this.process.writeLine(JSON.stringify({ type: "user", message: { role: "user", content: text } }));
  }

  answerPermission(requestId: string, allowed: boolean): void {
    const toolInput = this.questionInputs.get(requestId) ?? {};
    this.questionInputs.delete(requestId);
    this.process?.writeLine(
      JSON.stringify({
        type: "control_response",
        response: {
          subtype: "success",
          request_id: requestId,
          response: allowed
            ? { behavior: "allow", updatedInput: toolInput }
            : { behavior: "deny", message: "The person denied this in the Godot Wingman panel." },
        },
      }),
    );
  }

  stop(): void {
    this.process?.kill();
    this.process = null;
  }
}
