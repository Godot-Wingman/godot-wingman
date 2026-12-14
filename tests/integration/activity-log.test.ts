/** The activity log on disk records which tool ran, never what the AI sent or got back. */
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

describe("activity log", () => {
  test("keeps the tool name and outcome but not the arguments or the result", async () => {
    if (!editor) return;
    const secretNodeName = "SecretNodeNameForTheLogTest";
    const outcome = await editor.callTool("add_node", { type: "Node2D", name: secretNodeName });
    expect(outcome.isError).toBe(false);

    const logFile = Bun.file(join(editor.projectPath, ".godot", "godot_wingman", "activity.log"));
    expect(await logFile.exists()).toBe(true);
    const logText = await logFile.text();
    const lastEntry = JSON.parse(logText.trim().split("\n").at(-1) ?? "{}");
    expect(lastEntry.tool).toBe("add_node");
    expect(lastEntry.status).toBe("done");
    expect(logText).not.toContain(secretNodeName);
    expect(lastEntry.input).toBeUndefined();
    expect(lastEntry.result).toBeUndefined();
  });
});
