/**
 * The program the Godot addon starts to talk to an AI backend for the person.
 *
 * The addon and this host talk in lines of JSON over the host's standard input and output
 * (protocol version 1):
 *
 *   addon -> host   {"type":"hello"}
 *                   {"type":"start","conversationId":"c1","backend":"claude","projectPath":"...",
 *                    "model":"...","sessionId":"...","mode":"full",
 *                    "environment":{"NAME":"value"}}         (everything after projectPath is optional)
 *                   {"type":"send","conversationId":"c1","text":"..."}
 *                   {"type":"permission","conversationId":"c1","requestId":"...","allowed":true,"always":false}
 *                   {"type":"mode","conversationId":"c1","mode":"confirm"}
 *                   {"type":"abort","conversationId":"c1"}  (stops the answer, keeps the conversation)
 *                   {"type":"models","conversationId":"c1"}
 *                   {"type":"engine"}                        (is OpenCode on this computer?)
 *                   {"type":"install_engine"}                (download it; the person asked for this)
 *                   {"type":"stop","conversationId":"c1"}   (stops the AI and forgets the conversation)
 *                   {"type":"shutdown"}                     (stops every conversation and ends the host)
 *
 *   host -> addon   {"type":"ready","protocol":1}
 *                   {"type":"event","conversationId":"c1","event":{...HarnessEvent}}
 *                   {"type":"models","conversationId":"c1","models":[{...HarnessModel}]}
 *                   {"type":"engine","installed":false,"version":"1.19.6","downloadBytes":81943749,
 *                    "problem":"..."}                        (problem only after a failed download)
 *                   {"type":"engine_progress","receivedBytes":1,"totalBytes":2}
 *                   {"type":"problem","conversationId":"c1","message":"..."}  (a command was wrong)
 *
 * Closing the host's input also stops every conversation and ends the host, so a crashed editor
 * never leaves AI programs running.
 */
import { startHarnessConversation } from "./harness-conversations.ts";
import type {
  HarnessBackendName,
  HarnessConversation,
  HarnessConversationOptions,
  HarnessEvent,
  HarnessPermissionMode,
} from "./harness-types.ts";
import { findOpenCode, getOpenCodeArchive, installOpenCode, OPENCODE_VERSION } from "./opencode-install.ts";

export const HARNESS_HOST_PROTOCOL = 1;

const BACKEND_NAMES: readonly string[] = ["claude", "codex", "opencode"];
const PERMISSION_MODES: readonly unknown[] = ["full", "confirm", "read-only"];

export type StartConversation = (
  backend: HarnessBackendName,
  options: HarnessConversationOptions,
  onEvent: (event: HarnessEvent) => void,
) => HarnessConversation;

/** The program Wingman AI runs on. Tests put a fake one in its place. */
export interface Engine {
  isInstalled(): Promise<boolean>;
  install(onProgress: (receivedBytes: number, totalBytes: number) => void): Promise<unknown>;
  downloadBytes: number;
}

const openCodeEngine: Engine = {
  isInstalled: async () => (await findOpenCode()) !== null,
  install: (onProgress) => installOpenCode({ onProgress }),
  downloadBytes: getOpenCodeArchive()?.bytes ?? 0,
};

/** Only the text values of an object; undefined when there is nothing. */
function stringValues(value: unknown): Record<string, string> | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const entries = Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return entries.length === 0 ? undefined : Object.fromEntries(entries);
}

export class HarnessHost {
  private readonly conversations = new Map<string, HarnessConversation>();
  private isInstallingEngine = false;

  constructor(
    private readonly writeLine: (line: string) => void,
    /** How the AI backends start the Wingman MCP server for a project. */
    private readonly buildServerCommand: (projectPath: string) => string[],
    private readonly startConversation: StartConversation = startHarnessConversation,
    /** Called after a shutdown command, to end the program. */
    private readonly onShutdownRequested: () => void = () => {},
    private readonly engine: Engine = openCodeEngine,
  ) {}

  /** Handles one line the addon sent. */
  handleLine(line: string): void {
    let command: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(line);
      if (typeof parsed !== "object" || parsed === null) {
        throw new Error("not an object");
      }
      command = parsed as Record<string, unknown>;
    } catch {
      this.reportProblem(undefined, "The command is not a JSON object.");
      return;
    }
    const conversationId = typeof command.conversationId === "string" ? command.conversationId : undefined;

    switch (command.type) {
      case "hello":
        this.write({ type: "ready", protocol: HARNESS_HOST_PROTOCOL });
        return;
      case "shutdown":
        this.shutDown();
        this.onShutdownRequested();
        return;
      case "engine":
        void this.reportEngine();
        return;
      case "install_engine":
        void this.installEngine();
        return;
      case "start":
        this.start(conversationId, command);
        return;
      case "send": {
        const conversation = this.find(conversationId);
        if (conversation && typeof command.text === "string") {
          conversation.sendMessage(command.text);
        } else if (conversation) {
          this.reportProblem(conversationId, "send needs a text.");
        }
        return;
      }
      case "permission": {
        const conversation = this.find(conversationId);
        if (conversation && typeof command.requestId === "string") {
          conversation.answerPermission(command.requestId, command.allowed === true, command.always === true);
        }
        return;
      }
      case "mode": {
        const conversation = this.find(conversationId);
        if (conversation && PERMISSION_MODES.includes(command.mode)) {
          conversation.setMode?.(command.mode as HarnessPermissionMode);
        } else if (conversation) {
          this.reportProblem(conversationId, "mode must be full, confirm or read-only.");
        }
        return;
      }
      case "abort":
        this.find(conversationId)?.abort?.();
        return;
      case "models": {
        const conversation = this.find(conversationId);
        void conversation?.listModels?.().then(
          (models) => this.write({ type: "models", conversationId, models }),
          (error: unknown) => this.reportProblem(conversationId, String(error)),
        );
        return;
      }
      case "stop": {
        const conversation = this.find(conversationId);
        if (conversation && conversationId !== undefined) {
          conversation.stop();
          this.conversations.delete(conversationId);
        }
        return;
      }
      default:
        this.reportProblem(conversationId, `Unknown command: ${String(command.type)}.`);
    }
  }

  /** Stops every conversation. Called when the addon closes the host's input. */
  private async reportEngine(problem?: string): Promise<void> {
    const installed = await this.engine.isInstalled();
    this.write({
      type: "engine",
      installed,
      version: OPENCODE_VERSION,
      downloadBytes: this.engine.downloadBytes,
      ...(problem === undefined ? {} : { problem }),
    });
  }

  private async installEngine(): Promise<void> {
    if (this.isInstallingEngine) {
      return;
    }
    this.isInstallingEngine = true;
    let problem: string | undefined;
    let reportedPercent = -1;
    try {
      await this.engine.install((receivedBytes, totalBytes) => {
        const percent = Math.floor((receivedBytes * 100) / totalBytes);
        if (percent !== reportedPercent) {
          reportedPercent = percent;
          this.write({ type: "engine_progress", receivedBytes, totalBytes });
        }
      });
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    this.isInstallingEngine = false;
    await this.reportEngine(problem);
  }

  shutDown(): void {
    for (const conversation of this.conversations.values()) {
      conversation.stop();
    }
    this.conversations.clear();
  }

  private start(conversationId: string | undefined, command: Record<string, unknown>): void {
    if (conversationId === undefined || typeof command.projectPath !== "string") {
      this.reportProblem(conversationId, "start needs a conversationId and a projectPath.");
      return;
    }
    if (typeof command.backend !== "string" || !BACKEND_NAMES.includes(command.backend)) {
      this.reportProblem(conversationId, `The backend must be one of: ${BACKEND_NAMES.join(", ")}.`);
      return;
    }
    this.conversations.get(conversationId)?.stop();
    this.conversations.set(
      conversationId,
      this.startConversation(
        command.backend as HarnessBackendName,
        {
          projectPath: command.projectPath,
          model: typeof command.model === "string" ? command.model : undefined,
          sessionId: typeof command.sessionId === "string" ? command.sessionId : undefined,
          mode: PERMISSION_MODES.includes(command.mode) ? (command.mode as HarnessPermissionMode) : undefined,
          environment: stringValues(command.environment),
          wingmanServerCommand: this.buildServerCommand(command.projectPath),
        },
        (event) => this.write({ type: "event", conversationId, event }),
      ),
    );
  }

  private find(conversationId: string | undefined): HarnessConversation | undefined {
    const conversation = conversationId === undefined ? undefined : this.conversations.get(conversationId);
    if (!conversation) {
      this.reportProblem(conversationId, "There is no conversation with this id. Send start first.");
    }
    return conversation;
  }

  private reportProblem(conversationId: string | undefined, message: string): void {
    this.write({ type: "problem", conversationId, message });
  }

  private write(message: Record<string, unknown>): void {
    this.writeLine(JSON.stringify(message));
  }
}
