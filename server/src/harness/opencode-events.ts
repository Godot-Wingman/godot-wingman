/**
 * Turns the events of `opencode serve` (GET /event) into HarnessEvents for one session.
 *
 * A turn looks like: message.updated (the assistant's message), message.part.updated (a text or tool
 * part appears), message.part.delta (more text), permission.asked, ..., session.idle.
 */
import { EMPTY_USAGE, type HarnessEvent, type HarnessUsage } from "./harness-types.ts";

/** OpenCode wants to do something and waits for an answer. The conversation decides who answers. */
export interface OpenCodeQuestion {
  kind: "question";
  requestId: string;
  permission: string;
  /** What exactly, for example ["git --version"]. */
  patterns: string[];
  /** The patterns "always allow" would cover, for example ["git --version *"]. */
  alwaysPatterns: string[];
  details: unknown;
}

interface Part {
  id?: string;
  messageID?: string;
  type?: string;
  text?: string;
  tool?: string;
  callID?: string;
  state?: { status?: string; title?: string; input?: unknown; error?: string };
  cost?: number;
  tokens?: { input?: number; output?: number };
}

interface ServerEvent {
  type?: string;
  properties?: {
    sessionID?: string;
    part?: Part;
    partID?: string;
    delta?: string;
    info?: { id?: string; role?: string };
    error?: { name?: string; data?: { message?: string } };
    id?: string;
    permission?: string;
    patterns?: string[];
    always?: string[];
    metadata?: unknown;
  };
}

export class OpenCodeEventTranslator {
  private readonly assistantMessageIds = new Set<string>();
  /** Text parts of the assistant, with how much of each was passed on already. */
  private readonly passedOnTextLength = new Map<string, number>();
  private readonly reportedToolStates = new Set<string>();
  private usage: HarnessUsage = { ...EMPTY_USAGE };
  private isTurnRunning = false;

  constructor(private readonly sessionId: string) {}

  /** Call when a message of the person is sent: the next session.idle ends this turn. */
  startTurn(): void {
    this.isTurnRunning = true;
    this.usage = { ...EMPTY_USAGE };
  }

  translate(event: unknown): (HarnessEvent | OpenCodeQuestion)[] {
    const { type, properties } = event as ServerEvent;
    if (!properties || properties.sessionID !== this.sessionId) {
      return [];
    }
    switch (type) {
      case "message.updated":
        if (properties.info?.role === "assistant" && properties.info.id) {
          this.assistantMessageIds.add(properties.info.id);
        }
        return [];
      case "message.part.updated":
        return properties.part ? this.translatePart(properties.part) : [];
      case "message.part.delta": {
        const partId = properties.partID ?? "";
        const passedOn = this.passedOnTextLength.get(partId);
        if (passedOn === undefined || !properties.delta) {
          return [];
        }
        this.passedOnTextLength.set(partId, passedOn + properties.delta.length);
        return [{ kind: "text", partId, text: properties.delta }];
      }
      case "permission.asked":
        return [
          {
            kind: "question",
            requestId: properties.id ?? "",
            permission: properties.permission ?? "unknown",
            patterns: properties.patterns ?? [],
            alwaysPatterns: properties.always ?? [],
            details: properties.metadata ?? {},
          },
        ];
      case "session.error": {
        // Stopping a turn is reported as an error too; the person did that on purpose.
        if (properties.error?.name === "MessageAbortedError" || !this.isTurnRunning) {
          return [];
        }
        this.isTurnRunning = false;
        const message =
          properties.error?.data?.message ?? properties.error?.name ?? "OpenCode reported an error.";
        return [{ kind: "error", message }];
      }
      case "session.idle":
        if (!this.isTurnRunning) {
          return [];
        }
        this.isTurnRunning = false;
        return [{ kind: "turn_finished", usage: this.usage }];
      default:
        return [];
    }
  }

  private translatePart(part: Part): HarnessEvent[] {
    if (!part.messageID || !this.assistantMessageIds.has(part.messageID)) {
      return [];
    }
    if (part.type === "text" && part.id) {
      const passedOn = this.passedOnTextLength.get(part.id) ?? 0;
      const rest = (part.text ?? "").slice(passedOn);
      this.passedOnTextLength.set(part.id, passedOn + rest.length);
      return rest === "" ? [] : [{ kind: "text", partId: part.id, text: rest }];
    }
    if (part.type === "step-finish") {
      this.usage = {
        inputTokens: (this.usage.inputTokens ?? 0) + (part.tokens?.input ?? 0),
        outputTokens: (this.usage.outputTokens ?? 0) + (part.tokens?.output ?? 0),
        costInDollars: (this.usage.costInDollars ?? 0) + (part.cost ?? 0),
      };
      return [];
    }
    if (part.type === "tool" && part.callID) {
      const status = part.state?.status;
      if (status !== "running" && status !== "completed" && status !== "error") {
        return [];
      }
      const stateKey = `${part.callID}:${status}`;
      if (this.reportedToolStates.has(stateKey)) {
        return [];
      }
      this.reportedToolStates.add(stateKey);
      return [
        {
          kind: "tool_call",
          callId: part.callID,
          toolName: part.tool ?? "unknown",
          status: status === "error" ? "failed" : status === "completed" ? "completed" : "started",
          input: part.state?.input,
        },
      ];
    }
    return [];
  }
}
