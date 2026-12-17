/**
 * Talks to the real backends on this computer (OpenCode, Codex, Claude Code) and checks that each one
 * can call a Wingman tool. They use the person's own logins and cost a little, so they run only when
 * GODOT_WINGMAN_LIVE_HARNESS is set. OpenCode uses a free model and needs no login.
 */
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { startHarnessConversation } from "../../server/src/harness/harness-conversations.ts";
import type { HarnessBackendName, HarnessEvent } from "../../server/src/harness/harness-types.ts";
import { HOME_OVERRIDE_ENVIRONMENT_VARIABLE } from "../../server/src/product.ts";
import { startTestEditor } from "../helpers/test-editor.ts";

const isLive = process.env.GODOT_WINGMAN_LIVE_HARNESS !== undefined;
const serverEntryPoint = join(import.meta.dir, "..", "..", "server", "src", "main.ts");

function askForTheStatus(backend: HarnessBackendName, model?: string): Promise<HarnessEvent[]> {
  return new Promise((resolve) => {
    const events: HarnessEvent[] = [];
    const conversation = startHarnessConversation(
      backend,
      {
        projectPath: join(import.meta.dir, "..", "..", "test-project"),
        model,
        wingmanServerCommand: ["bun", serverEntryPoint],
      },
      (event) => {
        events.push(event);
        if (event.kind === "permission_request") {
          conversation.answerPermission(event.requestId, true);
        }
        if (event.kind === "turn_finished" || event.kind === "error") {
          conversation.stop();
          resolve(events);
        }
      },
    );
    conversation.sendMessage(
      "Call the get_status tool of the godot_wingman MCP server and quote its first line exactly. Do nothing else.",
    );
  });
}

describe.skipIf(!isLive)("real backends", () => {
  for (const [backend, model] of [
    ["opencode", "opencode/deepseek-v4.1-flash-free"],
    ["codex", undefined],
    ["claude", undefined],
  ] as const) {
    test(`${backend} calls a Wingman tool and answers`, async () => {
      const events = await askForTheStatus(backend, model);
      expect(events.find((event) => event.kind === "error")).toBeUndefined();
      expect(events.some((event) => event.kind === "session_started")).toBe(true);
      expect(events.some((event) => event.kind === "tool_call")).toBe(true);
      const answer = events.flatMap((event) => (event.kind === "text" ? [event.text] : [])).join(" ");
      expect(answer).toContain("Godot Wingman");
    }, 180_000);
  }
});

describe.skipIf(!isLive)("Wingman AI asks first", () => {
  test("a shell command waits for the person, runs after a yes and the turn ends", async () => {
    const events: HarnessEvent[] = [];
    await new Promise<void>((resolve) => {
      const conversation = startHarnessConversation(
        "opencode",
        {
          projectPath: join(import.meta.dir, "..", "..", "test-project"),
          wingmanServerCommand: ["bun", serverEntryPoint],
          mode: "confirm",
        },
        (event) => {
          events.push(event);
          if (event.kind === "permission_request") {
            conversation.answerPermission(event.requestId, true);
          }
          if (event.kind === "turn_finished" || event.kind === "error") {
            conversation.stop();
            resolve();
          }
        },
      );
      conversation.sendMessage(
        "Run the shell command: git --version  and tell me the version number. Nothing else.",
      );
    });
    expect(events.find((event) => event.kind === "error")).toBeUndefined();
    expect(events.find((event) => event.kind === "permission_request")).toMatchObject({ toolName: "bash" });
    expect(events.some((event) => event.kind === "tool_call" && event.status === "completed")).toBe(true);
  }, 180_000);
});

describe.skipIf(!isLive)("harness host program", () => {
  test("talks to OpenCode over standard input and output", async () => {
    const host = Bun.spawn(["bun", serverEntryPoint, "harness-host"], {
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    });
    const send = (message: unknown) => {
      host.stdin.write(`${JSON.stringify(message)}\n`);
      host.stdin.flush();
    };
    send({ type: "hello" });
    send({
      type: "start",
      conversationId: "c1",
      backend: "opencode",
      projectPath: join(import.meta.dir, "..", "..", "test-project"),
      model: "opencode/deepseek-v4.1-flash-free",
    });
    send({
      type: "send",
      conversationId: "c1",
      text: "Call the get_status tool of the godot_wingman MCP server and quote its first line exactly. Do nothing else.",
    });

    const messages: Array<{ type: string; protocol?: number; event?: { kind: string; text?: string } }> = [];
    const decoder = new TextDecoder();
    let pendingText = "";
    const reader = host.stdout.getReader();
    const deadline = Date.now() + 120_000;
    let isFinished = false;
    while (!isFinished && Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      pendingText += decoder.decode(value);
      for (const line of pendingText.split("\n").slice(0, -1)) {
        const message = JSON.parse(line);
        messages.push(message);
        isFinished ||= message.event?.kind === "turn_finished" || message.event?.kind === "error";
      }
      pendingText = pendingText.slice(pendingText.lastIndexOf("\n") + 1);
    }
    host.stdin.end();
    await host.exited;

    expect(messages[0]).toEqual({ type: "ready", protocol: 1 });
    expect(messages.some((message) => message.event?.kind === "error")).toBe(false);
    const answer = messages
      .flatMap((message) => (message.event?.kind === "text" ? [message.event.text] : []))
      .join(" ");
    expect(answer).toContain("Godot Wingman");
  }, 180_000);
});

describe.skipIf(!isLive)("Wingman AI and a real editor", () => {
  test("connects to the editor once, as Wingman AI, and leaves no program running", async () => {
    const editor = await startTestEditor();
    if (!editor) return;
    type Connection = { name: string };
    const readNames = async () =>
      (await editor.requestEditor<{ connections: Connection[] }>("get_session_state")).connections.map(
        (connection) => connection.name,
      );
    const namesBefore = await readNames();
    const host = Bun.spawn(["bun", serverEntryPoint, "harness-host"], {
      stdin: "pipe",
      stdout: "pipe",
      stderr: "ignore",
      env: { ...process.env, [HOME_OVERRIDE_ENVIRONMENT_VARIABLE]: editor.homeDirectory },
    });
    try {
      const send = (message: unknown) => {
        host.stdin.write(`${JSON.stringify(message)}\n`);
        host.stdin.flush();
      };
      send({ type: "start", conversationId: "c1", backend: "opencode", projectPath: editor.projectPath });
      send({
        type: "send",
        conversationId: "c1",
        text: "Call the get_editor_state tool once, then answer OK. Do nothing else.",
      });
      const decoder = new TextDecoder();
      const reader = host.stdout.getReader();
      let output = "";
      while (!output.includes('"turn_finished"') && !output.includes('"error"')) {
        const { value, done } = await reader.read();
        if (done) break;
        output += decoder.decode(value);
      }
      expect(output).toContain('"turn_finished"');
      expect(output).toContain("get_editor_state");
      expect((await readNames()).filter((name) => !namesBefore.includes(name))).toEqual(["Wingman AI"]);

      // What the panel does when the editor closes.
      send({ type: "shutdown" });
      await host.exited;
      await Bun.sleep(2000);
      expect(await readNames()).toEqual(namesBefore);
    } finally {
      host.kill();
      await editor.stop();
    }
  }, 240_000);
});
