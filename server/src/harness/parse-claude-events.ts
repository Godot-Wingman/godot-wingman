/**
 * Turns the JSON lines of `claude -p --output-format stream-json` into HarnessEvents.
 *
 * Besides messages, Claude sends permission questions as {"type":"control_request",
 * "request":{"subtype":"can_use_tool",...}} when it was started with --permission-prompt-tool stdio.
 */
import type { HarnessEvent, HarnessEventParser } from "./harness-types.ts";

interface ClaudeContentBlock {
  type?: string;
  text?: string;
  name?: string;
  is_error?: boolean;
}

interface ClaudeLine {
  type?: string;
  subtype?: string;
  session_id?: string;
  is_error?: boolean;
  result?: string;
  total_cost_usd?: number;
  usage?: { input_tokens?: number; output_tokens?: number };
  message?: { content?: ClaudeContentBlock[] | string };
  request_id?: string;
  request?: { subtype?: string; tool_name?: string; input?: unknown };
}

export class ClaudeEventParser implements HarnessEventParser {
  private hasAnnouncedSession = false;

  parseLine(line: string): HarnessEvent[] {
    let parsed: ClaudeLine;
    try {
      parsed = JSON.parse(line) as ClaudeLine;
    } catch {
      return [];
    }
    const events: HarnessEvent[] = [];
    if (parsed.session_id && !this.hasAnnouncedSession) {
      this.hasAnnouncedSession = true;
      events.push({ kind: "session_started", sessionId: parsed.session_id });
    }
    switch (parsed.type) {
      case "assistant":
        for (const block of Array.isArray(parsed.message?.content) ? parsed.message.content : []) {
          if (block.type === "text" && block.text) {
            events.push({ kind: "text", text: block.text });
          } else if (block.type === "tool_use") {
            events.push({ kind: "tool_call", toolName: block.name ?? "unknown", status: "started" });
          }
        }
        break;
      case "control_request":
        if (parsed.request?.subtype === "can_use_tool" && parsed.request_id) {
          events.push({
            kind: "permission_request",
            requestId: parsed.request_id,
            toolName: parsed.request.tool_name ?? "unknown",
            toolInput: parsed.request.input,
          });
        }
        break;
      case "result":
        if (parsed.is_error) {
          events.push({ kind: "error", message: parsed.result ?? "Claude reported an error." });
        } else {
          events.push({
            kind: "turn_finished",
            usage: {
              inputTokens: parsed.usage?.input_tokens ?? null,
              outputTokens: parsed.usage?.output_tokens ?? null,
              costInDollars: parsed.total_cost_usd ?? null,
            },
          });
        }
        break;
    }
    return events;
  }
}
