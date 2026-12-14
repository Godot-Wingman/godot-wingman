/**
 * The program the Godot addon starts to talk to an AI backend for the person.
 *
 * The addon and this host talk in lines of JSON over the host's standard input and output
 * (protocol version 1):
 *
 *   addon -> host   {"type":"hello"}
 *                   {"type":"start","conversationId":"c1","backend":"claude","projectPath":"...",
 *                    "model":"...","sessionId":"..."}        (model and sessionId are optional)
 *                   {"type":"send","conversationId":"c1","text":"..."}
 *                   {"type":"permission","conversationId":"c1","requestId":"...","allowed":true}
 *                   {"type":"stop","conversationId":"c1"}   (stops the AI and forgets the conversation)
 *                   {"type":"shutdown"}                     (stops every conversation and ends the host)
 *
 *   host -> addon   {"type":"ready","protocol":1}
 *                   {"type":"event","conversationId":"c1","event":{...HarnessEvent}}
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
} from "./harness-types.ts";

export const HARNESS_HOST_PROTOCOL = 1;

const BACKEND_NAMES: readonly string[] = ["claude", "codex", "opencode"];

export type StartConversation = (
  backend: HarnessBackendName,
  options: HarnessConversationOptions,
  onEvent: (event: HarnessEvent) => void,
) => HarnessConversation;

export class HarnessHost {
  private readonly conversations = new Map<string, HarnessConversation>();

  constructor(
    private readonly writeLine: (line: string) => void,
    /** How the AI backends start the Wingman MCP server for a project. */
    private readonly buildServerCommand: (projectPath: string) => string[],
    private readonly startConversation: StartConversation = startHarnessConversation,
    /** Called after a shutdown command, to end the program. */
    private readonly onShutdownRequested: () => void = () => {},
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
          conversation.answerPermission(command.requestId, command.allowed === true);
        }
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
