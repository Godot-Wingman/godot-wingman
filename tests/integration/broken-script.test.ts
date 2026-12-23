/**
 * A script Godot cannot parse is reported as an error, and can be taken back.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

const WORKING = 'extends Node\n\n\nfunc greet() -> String:\n\treturn "hello"\n';
const BROKEN = 'extends Node\n\n\nfunc greet( -> String:\n\treturn "hello"\n';

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor();
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

function readScript(testEditor: TestEditor, name: string): Promise<string> {
  return Bun.file(join(testEditor.projectPath, name)).text();
}

async function createWorkingScript(testEditor: TestEditor, name: string): Promise<void> {
  const outcome = await testEditor.callTool("create_script", { path: `res://${name}`, content: WORKING });
  expect(outcome.isError).toBe(false);
}

describe("broken scripts", () => {
  test("edit_script says it failed and keeps the file", async () => {
    if (!editor) return;
    await createWorkingScript(editor, "kept.gd");
    const outcome = await editor.callTool("edit_script", { path: "res://kept.gd", content: BROKEN });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("was written");
    expect(outcome.text).toContain('"valid":false');
    expect(await readScript(editor, "kept.gd")).toBe(BROKEN);
  });

  test("revert_on_error puts the old text back", async () => {
    if (!editor) return;
    await createWorkingScript(editor, "reverted.gd");
    const outcome = await editor.callTool("edit_script", {
      path: "res://reverted.gd",
      content: BROKEN,
      revert_on_error: true,
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("undone");
    expect(await readScript(editor, "reverted.gd")).toBe(WORKING);
    const { result } = JSON.parse(
      (
        await editor.callTool("execute_editor_script", {
          code: 'return load("res://reverted.gd").source_code',
        })
      ).texts[0] ?? "{}",
    ) as { result: string };
    expect(result).toBe(WORKING);
  });

  test("revert_on_error keeps a change that works", async () => {
    if (!editor) return;
    await createWorkingScript(editor, "fine.gd");
    const outcome = await editor.callTool("edit_script", {
      path: "res://fine.gd",
      old_text: "hello",
      new_text: "hi",
      revert_on_error: true,
    });
    expect(outcome.isError).toBe(false);
    expect(await readScript(editor, "fine.gd")).toContain('"hi"');
  });

  test("create_script says it failed", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("create_script", { path: "res://new_broken.gd", content: BROKEN });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("was written");
  });
});
