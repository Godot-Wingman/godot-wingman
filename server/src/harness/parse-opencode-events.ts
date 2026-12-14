/**
 * Turns the JSON lines of `opencode run --format json` into HarnessEvents.
 *
 * Lines look like {"type":"text","sessionID":"ses_...","part":{"text":"ok"}} (one JSON object per line).
 */
import { EMPTY_USAGE, type HarnessEvent, type HarnessEventParser } from "./harness-types.ts";

interface OpenCodeLine {
  type?: string;
  sessionID?: string;
  error?: { message?: string; data?: { message?: string }; name?: string };
  part?: {
    type?: string;
    text?: string;
    tool?: string;
    state?: { status?: string; error?: string };
    reason?: string;
    cost?: number;
    tokens?: { input?: number; output?: number };
  };
}

export class OpenCodeEventParser implements HarnessEventParser {
  private hasAnnouncedSession = false;

  parseLine(line: string): HarnessEvent[] {
    let parsed: OpenCodeLine;
    try {
      parsed = JSON.parse(line) as OpenCodeLine;
    } catch {
      return [];
    }
    const events: HarnessEvent[] = [];
    if (parsed.sessionID && !this.hasAnnouncedSession) {
      this.hasAnnouncedSession = true;
      events.push({ kind: "session_started", sessionId: parsed.sessionID });
    }
    switch (parsed.type) {
      case "text":
        if (parsed.part?.text) {
          events.push({ kind: "text", text: parsed.part.text });
        }
        break;
      case "tool_use": {
        const status = parsed.part?.state?.status;
        events.push({
          kind: "tool_call",
          toolName: parsed.part?.tool ?? "unknown",
          status: status === "error" ? "failed" : status === "completed" ? "completed" : "started",
        });
        break;
      }
      case "step_finish":
        // A step that stops for any reason except a tool call ends the turn.
        if (parsed.part?.reason && parsed.part.reason !== "tool-calls") {
          events.push({
            kind: "turn_finished",
            usage: {
              ...EMPTY_USAGE,
              inputTokens: parsed.part.tokens?.input ?? null,
              outputTokens: parsed.part.tokens?.output ?? null,
              costInDollars: parsed.part.cost ?? null,
            },
          });
        }
        break;
      case "error":
        events.push({
          kind: "error",
          message:
            parsed.error?.data?.message ??
            parsed.error?.message ??
            parsed.error?.name ??
            "OpenCode reported an error.",
        });
        break;
    }
    return events;
  }
}
