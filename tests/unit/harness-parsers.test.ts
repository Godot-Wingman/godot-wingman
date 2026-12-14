import { describe, expect, test } from "bun:test";
import type { HarnessEvent, HarnessEventParser } from "../../server/src/harness/harness-types.ts";
import { ClaudeEventParser } from "../../server/src/harness/parse-claude-events.ts";
import { CodexEventParser } from "../../server/src/harness/parse-codex-events.ts";
import { OpenCodeEventParser } from "../../server/src/harness/parse-opencode-events.ts";

function parseAll(parser: HarnessEventParser, lines: string[]): HarnessEvent[] {
  return lines.flatMap((line) => parser.parseLine(line));
}

describe("OpenCode events (lines copied from a real run)", () => {
  test("a plain answer", () => {
    const events = parseAll(new OpenCodeEventParser(), [
      '{"type":"step_start","timestamp":1,"sessionID":"ses_d89b2a45","part":{"type":"step-start"}}',
      '{"type":"text","timestamp":2,"sessionID":"ses_d89b2a45","part":{"type":"text","text":"ok"}}',
      '{"type":"step_finish","timestamp":3,"sessionID":"ses_d89b2a45","part":{"type":"step-finish","reason":"stop","tokens":{"total":23640,"input":21845,"output":3},"cost":0}}',
    ]);
    expect(events).toEqual([
      { kind: "session_started", sessionId: "ses_d89b2a45" },
      { kind: "text", text: "ok" },
      { kind: "turn_finished", usage: { inputTokens: 21845, outputTokens: 3, costInDollars: 0 } },
    ]);
  });

  test("a tool call does not end the turn", () => {
    const events = parseAll(new OpenCodeEventParser(), [
      '{"type":"tool_use","sessionID":"s","part":{"type":"tool","tool":"wingman_test_get_status","state":{"status":"completed"}}}',
      '{"type":"step_finish","sessionID":"s","part":{"type":"step-finish","reason":"tool-calls","tokens":{"input":1,"output":1}}}',
    ]);
    expect(events.map((event) => event.kind)).toEqual(["session_started", "tool_call"]);
  });

  test("ignores lines that are not JSON and reports errors", () => {
    const parser = new OpenCodeEventParser();
    expect(parser.parseLine("not json")).toEqual([]);
    expect(
      parser.parseLine('{"type":"error","error":{"name":"APIError","data":{"message":"no key"}}}'),
    ).toEqual([{ kind: "error", message: "no key" }]);
  });
});

describe("Codex events (lines copied from a real run)", () => {
  test("a plain answer", () => {
    const events = parseAll(new CodexEventParser(), [
      '{"type":"thread.started","thread_id":"01a2761e"}',
      '{"type":"turn.started"}',
      '{"type":"item.completed","item":{"id":"item_0","type":"agent_message","text":"ok","phase":"final_answer"}}',
      '{"type":"turn.completed","usage":{"input_tokens":14501,"cached_input_tokens":11136,"output_tokens":5}}',
    ]);
    expect(events).toEqual([
      { kind: "session_started", sessionId: "01a2761e" },
      { kind: "text", text: "ok" },
      { kind: "turn_finished", usage: { inputTokens: 14501, outputTokens: 5, costInDollars: null } },
    ]);
  });

  test("a call to an MCP tool", () => {
    const events = parseAll(new CodexEventParser(), [
      '{"type":"item.started","item":{"type":"mcp_tool_call","server":"wingman_test","tool":"get_status","status":"in_progress"}}',
      '{"type":"item.completed","item":{"type":"mcp_tool_call","server":"wingman_test","tool":"get_status","status":"completed"}}',
    ]);
    expect(events).toEqual([
      { kind: "tool_call", toolName: "wingman_test.get_status", status: "started" },
      { kind: "tool_call", toolName: "wingman_test.get_status", status: "completed" },
    ]);
  });
});

describe("Claude events", () => {
  test("an answer, a permission question and the end of the turn", () => {
    const events = parseAll(new ClaudeEventParser(), [
      '{"type":"system","subtype":"init","session_id":"9cd1cb51"}',
      '{"type":"assistant","session_id":"9cd1cb51","message":{"content":[{"type":"text","text":"Searching."},{"type":"tool_use","name":"WebSearch","input":{}}]}}',
      '{"type":"control_request","request_id":"req-1","request":{"subtype":"can_use_tool","tool_name":"WebSearch","input":{"query":"godot"}}}',
      '{"type":"result","session_id":"9cd1cb51","is_error":false,"result":"done","total_cost_usd":0.1,"usage":{"input_tokens":2,"output_tokens":4}}',
    ]);
    expect(events).toEqual([
      { kind: "session_started", sessionId: "9cd1cb51" },
      { kind: "text", text: "Searching." },
      { kind: "tool_call", toolName: "WebSearch", status: "started" },
      {
        kind: "permission_request",
        requestId: "req-1",
        toolName: "WebSearch",
        toolInput: { query: "godot" },
      },
      { kind: "turn_finished", usage: { inputTokens: 2, outputTokens: 4, costInDollars: 0.1 } },
    ]);
  });

  test("an error result is shown as an error", () => {
    expect(
      new ClaudeEventParser().parseLine('{"type":"result","is_error":true,"result":"Not logged in"}'),
    ).toEqual([{ kind: "error", message: "Not logged in" }]);
  });
});
