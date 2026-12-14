/**
 * Turns the JSON lines of `codex exec --json` into HarnessEvents.
 *
 * Lines look like {"type":"thread.started","thread_id":"..."}, {"type":"item.completed","item":{...}}
 * and {"type":"turn.completed","usage":{...}}.
 */
import type { HarnessEvent, HarnessEventParser } from "./harness-types.ts";

interface CodexLine {
  type?: string;
  thread_id?: string;
  message?: string;
  error?: { message?: string };
  item?: { type?: string; text?: string; tool?: string; server?: string; status?: string };
  usage?: { input_tokens?: number; output_tokens?: number };
}

export class CodexEventParser implements HarnessEventParser {
  parseLine(line: string): HarnessEvent[] {
    let parsed: CodexLine;
    try {
      parsed = JSON.parse(line) as CodexLine;
    } catch {
      return [];
    }
    switch (parsed.type) {
      case "thread.started":
        return parsed.thread_id ? [{ kind: "session_started", sessionId: parsed.thread_id }] : [];
      case "item.started":
        return parsed.item?.type === "mcp_tool_call"
          ? [{ kind: "tool_call", toolName: describeMcpTool(parsed.item), status: "started" }]
          : [];
      case "item.completed":
        if (parsed.item?.type === "agent_message" && parsed.item.text) {
          return [{ kind: "text", text: parsed.item.text }];
        }
        if (parsed.item?.type === "mcp_tool_call") {
          return [
            {
              kind: "tool_call",
              toolName: describeMcpTool(parsed.item),
              status: parsed.item.status === "failed" ? "failed" : "completed",
            },
          ];
        }
        return [];
      case "turn.completed":
        return [
          {
            kind: "turn_finished",
            usage: {
              inputTokens: parsed.usage?.input_tokens ?? null,
              outputTokens: parsed.usage?.output_tokens ?? null,
              costInDollars: null,
            },
          },
        ];
      case "turn.failed":
      case "error":
        return [
          { kind: "error", message: parsed.error?.message ?? parsed.message ?? "Codex reported an error." },
        ];
      default:
        return [];
    }
  }
}

function describeMcpTool(item: { server?: string; tool?: string }): string {
  return item.server ? `${item.server}.${item.tool ?? "unknown"}` : (item.tool ?? "unknown");
}
