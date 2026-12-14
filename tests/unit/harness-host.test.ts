import { describe, expect, test } from "bun:test";
import {
  HARNESS_HOST_PROTOCOL,
  HarnessHost,
  type StartConversation,
} from "../../server/src/harness/harness-host.ts";
import type {
  HarnessConversation,
  HarnessConversationOptions,
  HarnessEvent,
} from "../../server/src/harness/harness-types.ts";

function createHostWithFakeBackend() {
  const output: Record<string, unknown>[] = [];
  const calls: string[] = [];
  let emitEvent: (event: HarnessEvent) => void = () => {};
  let startedOptions: HarnessConversationOptions | undefined;
  const startConversation: StartConversation = (backend, options, onEvent) => {
    startedOptions = options;
    emitEvent = onEvent;
    calls.push(`start ${backend}`);
    return {
      backend,
      sendMessage: (text) => calls.push(`send ${text}`),
      answerPermission: (requestId, allowed) => calls.push(`permission ${requestId} ${allowed}`),
      stop: () => calls.push("stop"),
    } satisfies HarnessConversation;
  };
  let shutdownRequested = false;
  const host = new HarnessHost(
    (line) => output.push(JSON.parse(line)),
    (projectPath) => ["godot-wingman", "--project", projectPath],
    startConversation,
    () => {
      shutdownRequested = true;
    },
  );
  return {
    host,
    wasShutdownRequested: () => shutdownRequested,
    output,
    calls,
    emit: (event: HarnessEvent) => emitEvent(event),
    getOptions: () => startedOptions,
  };
}

describe("harness host", () => {
  test("answers hello with its protocol number", () => {
    const { host, output } = createHostWithFakeBackend();
    host.handleLine('{"type":"hello"}');
    expect(output).toEqual([{ type: "ready", protocol: HARNESS_HOST_PROTOCOL }]);
  });

  test("starts a conversation, forwards messages and events, and stops it", () => {
    const { host, output, calls, emit, getOptions } = createHostWithFakeBackend();
    host.handleLine(
      '{"type":"start","conversationId":"c1","backend":"opencode","projectPath":"C:/game","model":"m"}',
    );
    expect(getOptions()?.wingmanServerCommand).toEqual(["godot-wingman", "--project", "C:/game"]);
    expect(getOptions()?.model).toBe("m");

    host.handleLine('{"type":"send","conversationId":"c1","text":"hello"}');
    host.handleLine('{"type":"permission","conversationId":"c1","requestId":"r1","allowed":true}');
    emit({ kind: "text", text: "hi" });
    host.handleLine('{"type":"stop","conversationId":"c1"}');
    host.handleLine('{"type":"send","conversationId":"c1","text":"again"}');

    expect(calls).toEqual(["start opencode", "send hello", "permission r1 true", "stop"]);
    expect(output[0]).toEqual({ type: "event", conversationId: "c1", event: { kind: "text", text: "hi" } });
    expect(output[1]?.type).toBe("problem");
  });

  test("reports bad commands instead of crashing", () => {
    const { host, output } = createHostWithFakeBackend();
    host.handleLine("not json");
    host.handleLine('{"type":"start","conversationId":"c1","backend":"nope","projectPath":"x"}');
    host.handleLine('{"type":"dance"}');
    expect(output.map((message) => message.type)).toEqual(["problem", "problem", "problem"]);
  });

  test("a shutdown command stops every conversation and ends the program", () => {
    const { host, calls, wasShutdownRequested } = createHostWithFakeBackend();
    host.handleLine('{"type":"start","conversationId":"a","backend":"claude","projectPath":"x"}');
    host.handleLine('{"type":"shutdown"}');
    expect(calls).toEqual(["start claude", "stop"]);
    expect(wasShutdownRequested()).toBe(true);
  });

  test("shutting down stops every conversation", () => {
    const { host, calls } = createHostWithFakeBackend();
    host.handleLine('{"type":"start","conversationId":"a","backend":"claude","projectPath":"x"}');
    host.handleLine('{"type":"start","conversationId":"b","backend":"codex","projectPath":"x"}');
    host.shutDown();
    expect(calls.filter((call) => call === "stop")).toHaveLength(2);
  });
});
