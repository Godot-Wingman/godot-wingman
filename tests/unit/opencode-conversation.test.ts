/**
 * Wingman AI's conversation against a fake OpenCode server. The events are shortened copies of what
 * `opencode serve` 1.19.6 sent for a real prompt.
 */
import { describe, expect, test } from "bun:test";
import type { HarnessEvent, HarnessPermissionMode } from "../../server/src/harness/harness-types.ts";
import {
  DEFAULT_OPENCODE_MODEL,
  matchesWildcard,
  OpenCodeConversation,
} from "../../server/src/harness/opencode-conversation.ts";
import type { OpenCodeConnection, OpenCodeServerOptions } from "../../server/src/harness/opencode-server.ts";

const SESSION = "ses_1";

class FakeOpenCode implements OpenCodeConnection {
  readonly requests: { method: string; path: string; body: unknown }[] = [];
  isStopped = false;
  mcpServers: Record<string, { status: string }> = {
    godot_wingman: { status: "connected" },
    "godot-wingman": { status: "disabled" },
    "my files": { status: "connected" },
  };
  startOptions: OpenCodeServerOptions | null = null;
  private onEvent: (event: unknown) => void = () => {};
  private onClosed: (reason: string) => void = () => {};

  connect = (options: OpenCodeServerOptions): Promise<OpenCodeConnection> => {
    this.startOptions = options;
    return Promise.resolve(this);
  };

  request(method: string, path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
    this.requests.push({ method, path, body });
    if (method === "POST" && path === "/session") {
      return Promise.resolve({ status: 200, data: { id: SESSION } });
    }
    if (method === "GET" && path === "/mcp") {
      return Promise.resolve({ status: 200, data: this.mcpServers });
    }
    if (method === "GET" && path === "/session/ses_gone") {
      return Promise.resolve({ status: 404, data: null });
    }
    if (path === "/config/providers") {
      const models = {
        "free-one": { name: "Free One", cost: { input: 0, output: 0 } },
        paid: { cost: { input: 1, output: 2 } },
      };
      return Promise.resolve({ status: 200, data: { providers: [{ id: "opencode", name: "Zen", models }] } });
    }
    return Promise.resolve({ status: 204, data: null });
  }

  listen(onEvent: (event: unknown) => void, onClosed: (reason: string) => void): void {
    this.onEvent = onEvent;
    this.onClosed = onClosed;
  }

  stop(): void {
    this.isStopped = true;
  }

  send(type: string, properties: Record<string, unknown>): void {
    this.onEvent({ type, properties: { sessionID: SESSION, ...properties } });
  }

  close(): void {
    this.onClosed("The connection to OpenCode closed.");
  }

  replies(): unknown[] {
    return this.requests
      .filter((request) => request.path.startsWith("/permission/"))
      .map((request) => request.body);
  }
}

function startConversation(mode?: HarnessPermissionMode, sessionId?: string) {
  const server = new FakeOpenCode();
  const events: HarnessEvent[] = [];
  const conversation = new OpenCodeConversation(
    { projectPath: "C:/game", wingmanServerCommand: ["godot-wingman"], mode, sessionId },
    (event) => events.push(event),
    server.connect,
  );
  return { server, events, conversation };
}

/** Lets the pending promises of the conversation run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const askToRun = (server: FakeOpenCode, requestId: string, command: string) =>
  server.send("permission.asked", {
    id: requestId,
    permission: "bash",
    patterns: [command],
    always: [`${command.split(" ")[0]} *`],
    metadata: { command },
  });

describe("Wingman AI conversation", () => {
  test("sends the message with the model and passes the streamed answer on once", async () => {
    const { server, events, conversation } = startConversation();
    conversation.sendMessage("hello");
    await settle();

    const prompt = server.requests.find((request) => request.path.endsWith("/prompt_async"));
    expect(prompt?.body).toEqual({
      model: { providerID: "opencode", modelID: DEFAULT_OPENCODE_MODEL.split("/")[1] },
      parts: [{ type: "text", text: "hello" }],
    });
    // The person's own message comes back as a part too, and must not be shown as the answer.
    server.send("message.updated", { info: { id: "msg_user", role: "user" } });
    server.send("message.part.updated", {
      part: { id: "p0", messageID: "msg_user", type: "text", text: "hello" },
    });
    server.send("message.updated", { info: { id: "msg_ai", role: "assistant" } });
    server.send("message.part.updated", { part: { id: "p1", messageID: "msg_ai", type: "text", text: "" } });
    server.send("message.part.delta", { partID: "p1", field: "text", delta: "Git " });
    server.send("message.part.delta", { partID: "p1", field: "text", delta: "is" });
    server.send("message.part.updated", {
      part: { id: "p1", messageID: "msg_ai", type: "text", text: "Git is here." },
    });
    server.send("message.part.updated", {
      part: { messageID: "msg_ai", type: "step-finish", cost: 0, tokens: { input: 10, output: 3 } },
    });
    server.send("session.idle", {});

    expect(events).toEqual([
      { kind: "session_started", sessionId: SESSION },
      { kind: "text", partId: "p1", text: "Git " },
      { kind: "text", partId: "p1", text: "is" },
      { kind: "text", partId: "p1", text: " here." },
      { kind: "turn_finished", usage: { inputTokens: 10, outputTokens: 3, costInDollars: 0 } },
    ]);
  });

  test("reports each step of a tool once", async () => {
    const { server, events, conversation } = startConversation();
    conversation.sendMessage("hello");
    await settle();
    server.send("message.updated", { info: { id: "msg_ai", role: "assistant" } });
    for (const status of ["pending", "running", "running", "completed"]) {
      server.send("message.part.updated", {
        part: { messageID: "msg_ai", type: "tool", tool: "bash", callID: "c1", state: { status } },
      });
    }
    const statuses = events.flatMap((event) => (event.kind === "tool_call" ? [event.status] : []));
    expect(statuses).toEqual(["started", "completed"]);
  });

  test("full access answers yes without asking the person", async () => {
    const { server, events, conversation } = startConversation("full");
    conversation.sendMessage("hello");
    await settle();
    askToRun(server, "per_1", "git --version");
    await settle();
    expect(server.replies()).toEqual([{ reply: "once" }]);
    expect(events.some((event) => event.kind === "permission_request")).toBe(false);
  });

  test("read-only answers no", async () => {
    const { server, conversation } = startConversation("read-only");
    conversation.sendMessage("hello");
    await settle();
    askToRun(server, "per_1", "rm -rf build");
    await settle();
    expect(server.replies()).toEqual([{ reply: "reject" }]);
  });

  test("ask first waits for the person, and always is remembered until the mode changes", async () => {
    const { server, events, conversation } = startConversation("confirm");
    conversation.sendMessage("hello");
    await settle();

    askToRun(server, "per_1", "git status");
    await settle();
    expect(server.replies()).toEqual([]);
    expect(events.at(-1)).toMatchObject({ kind: "permission_request", requestId: "per_1", toolName: "bash" });
    conversation.answerPermission("per_1", true, true);

    askToRun(server, "per_2", "git log");
    await settle();
    expect(server.replies()).toEqual([{ reply: "once" }, { reply: "once" }]);

    conversation.setMode("confirm");
    askToRun(server, "per_3", "git diff");
    await settle();
    expect(events.at(-1)).toMatchObject({ kind: "permission_request", requestId: "per_3" });
  });

  test("switching the mode answers a question that is still open", async () => {
    const { server, conversation } = startConversation("confirm");
    conversation.sendMessage("hello");
    await settle();
    askToRun(server, "per_1", "git status");
    conversation.setMode("read-only");
    await settle();
    expect(server.replies()).toEqual([{ reply: "reject" }]);
  });

  test("gives Godot's tools to the AI under its own name and leaves the chat tools out", async () => {
    const { server, conversation } = startConversation();
    conversation.sendMessage("hello");
    await settle();
    const configuration = JSON.parse(server.startOptions?.environment.OPENCODE_CONFIG_CONTENT ?? "{}") as {
      mcp: { godot_wingman: { command: string[]; environment: Record<string, string> } };
      tools: Record<string, boolean>;
    };
    expect(configuration.mcp.godot_wingman.command).toEqual(["godot-wingman"]);
    expect(configuration.mcp.godot_wingman.environment.GODOT_WINGMAN_APP_NAME).toBe("wingman-ai");
    expect(configuration.tools.godot_wingman_wait_for_person_message).toBe(false);
  });

  test("a session that no longer exists is replaced by a new one", async () => {
    const { events, conversation } = startConversation("full", "ses_gone");
    conversation.sendMessage("hello");
    await settle();
    expect(events).toContainEqual({ kind: "session_started", sessionId: SESSION });
  });

  test("an error ends the turn once, and a dead server is reported", async () => {
    const { server, events, conversation } = startConversation();
    conversation.sendMessage("hello");
    await settle();
    server.send("session.error", { error: { name: "APIError", data: { message: "No credit left." } } });
    server.send("session.idle", {});
    expect(events.slice(1)).toEqual([{ kind: "error", message: "No credit left." }]);

    conversation.sendMessage("again");
    await settle();
    server.close();
    expect(events.at(-1)).toEqual({ kind: "error", message: "The connection to OpenCode closed." });
    expect(server.isStopped).toBe(true);
  });

  test("lists the models and marks the free ones", async () => {
    const { conversation } = startConversation();
    expect(await conversation.listModels()).toEqual([
      { id: "opencode/free-one", name: "Free One", providerName: "Zen", isFree: true },
      { id: "opencode/paid", name: "paid", providerName: "Zen", isFree: false },
    ]);
  });

  test("an always rule covers the same command with other arguments", () => {
    expect(matchesWildcard("git status", "git status *")).toBe(true);
    expect(matchesWildcard("git status --short", "git status *")).toBe(true);
    expect(matchesWildcard("git push", "git status *")).toBe(false);
    expect(matchesWildcard("anything at all", "*")).toBe(true);
  });
});

describe("Wingman AI and the person's own OpenCode settings", () => {
  test("only Wingman's own tool server stays, and it is stopped at once", async () => {
    const { server, conversation } = startConversation();
    conversation.sendMessage("hello");
    await Bun.sleep(0);
    await Bun.sleep(0);
    const disconnected = server.requests.filter((request) => request.path.endsWith("/disconnect"));
    expect(disconnected.map((request) => request.path)).toEqual(["/mcp/my%20files/disconnect"]);
    const configuration = JSON.parse(server.startOptions?.environment.OPENCODE_CONFIG_CONTENT ?? "{}");
    expect(configuration.mcp["godot-wingman"].enabled).toBe(false);
    expect(server.startOptions?.environment.GODOT_WINGMAN_APP_NAME).toBe("wingman-ai");
    conversation.stop();
    expect(server.isStopped).toBe(true);
  });
});
