/**
 * Stands in for `godot-wingman harness-host` in editor tests of the panel: same lines of JSON,
 * no AI. A message is answered with some text, a finished step and a question; the answer to
 * the question ends the turn. It says back what it was started with, so tests can check it.
 */
export {};

function write(message: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function event(conversationId: string, content: Record<string, unknown>): void {
  write({ type: "event", conversationId, event: content });
}

let startedWith = "";
/** With "missing-engine" as an argument, OpenCode has to be downloaded first. */
let isInstalled = !process.argv.includes("missing-engine");
const engine = () => ({ type: "engine", installed: isInstalled, version: "1.19.6", downloadBytes: 81943749 });
let pendingText = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk: string) => {
  pendingText += chunk;
  let newlineIndex = pendingText.indexOf("\n");
  while (newlineIndex >= 0) {
    const line = pendingText.slice(0, newlineIndex).trim();
    pendingText = pendingText.slice(newlineIndex + 1);
    newlineIndex = pendingText.indexOf("\n");
    if (line === "") {
      continue;
    }
    const command = JSON.parse(line) as Record<string, unknown>;
    const conversationId = String(command.conversationId ?? "");
    switch (command.type) {
      case "hello":
        write({ type: "ready", protocol: 1 });
        break;
      case "engine":
        write(engine());
        break;
      case "install_engine":
        write({ type: "engine_progress", receivedBytes: 40, totalBytes: 80 });
        isInstalled = true;
        write(engine());
        break;
      case "start": {
        const environment = Object.keys((command.environment ?? {}) as object).join(",");
        startedWith = `model=${command.model} mode=${command.mode} environment=${environment}`;
        break;
      }
      case "send":
        event(conversationId, { kind: "session_started", sessionId: "ses_fake" });
        event(conversationId, { kind: "text", partId: "p1", text: `${startedWith}\n` });
        event(conversationId, { kind: "text", partId: "p1", text: "I will look at the scene first." });
        event(conversationId, {
          kind: "tool_call",
          callId: "c1",
          toolName: "godot_wingman_add_node",
          status: "started",
          input: { name: "Camera2D" },
        });
        event(conversationId, {
          kind: "tool_call",
          callId: "c1",
          toolName: "godot_wingman_add_node",
          status: "completed",
        });
        event(conversationId, {
          kind: "permission_request",
          requestId: "q1",
          toolName: "bash",
          toolInput: { patterns: ["git status"] },
        });
        break;
      case "permission":
        event(conversationId, { kind: "text", partId: "p2", text: `allowed=${command.allowed}` });
        event(conversationId, { kind: "turn_finished", usage: {} });
        break;
      case "models":
        write({
          type: "models",
          conversationId,
          models: [{ id: "opencode/fake-free", name: "Fake Free", providerName: "OpenCode", isFree: true }],
        });
        break;
      case "shutdown":
        process.exit(0);
    }
  }
});
process.stdin.on("end", () => process.exit(0));
