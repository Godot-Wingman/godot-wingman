/**
 * Talks to the real backends on this computer (OpenCode, Codex, Claude Code) and checks that each one
 * can call a Wingman tool. They use the person's own logins and cost a little, so they run only when
 * GODOT_WINGMAN_LIVE_HARNESS is set. OpenCode uses a free model and needs no login.
 */
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { startHarnessConversation } from "../../server/src/harness/harness-conversations.ts";
import type { HarnessBackendName, HarnessEvent } from "../../server/src/harness/harness-types.ts";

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
