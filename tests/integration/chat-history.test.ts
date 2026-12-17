/** Messages that leave the visible chat are archived, never deleted. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor();
}, 240_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

describe("chat history", () => {
  test("messages beyond the 200 that chat.json keeps go to chat-history.jsonl", async () => {
    if (!editor) return;
    const messageCount = 215;
    for (let number = 1; number <= messageCount; number++) {
      const outcome = await editor.callTool("tell_other_ais", { message: `history test message ${number}` });
      expect(outcome.isError).toBe(false);
    }

    const dataDirectory = join(editor.projectPath, ".godot", "godot_wingman");
    const historyFile = Bun.file(join(dataDirectory, "chat-history.jsonl"));
    expect(await historyFile.exists()).toBe(true);
    const archived = (await historyFile.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { text: string });
    expect(archived.length).toBeGreaterThanOrEqual(15);
    expect(archived.some((message) => message.text === "history test message 1")).toBe(true);
  }, 60_000); // 215 calls one after another: several seconds, and longer on a busy computer.
});
