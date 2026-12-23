/** What an AI changed in one step: the old and new lines of a file, the nodes of a scene. */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor({ initialToolsets: ["core", "scene", "inspector", "script", "filesystem"] });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

interface ChangedFile {
  path: string;
  change: "added" | "changed" | "deleted";
  added_lines: number;
  removed_lines: number;
  lines: { kind: "same" | "added" | "removed"; old_line: number; new_line: number; text: string }[];
  nodes: { change: "added" | "changed" | "removed"; path: string; type: string; properties: string[] }[];
}

async function getLastChanges(testEditor: TestEditor): Promise<ChangedFile[]> {
  const state = await testEditor.requestEditor<{ activity: { id: number }[] }>("get_session_state");
  const changes = await testEditor.requestEditor<{ files: ChangedFile[] }>("get_step_changes", {
    activity_id: state.activity.at(-1)?.id,
  });
  return changes.files;
}

describe("what a step changed", () => {
  test("shows the old and the new line of a script with its line numbers", async () => {
    if (!editor) return;
    await editor.callTool("edit_script", { path: "res://player.gd", old_text: "200.0", new_text: "250.0" });
    const [file] = await getLastChanges(editor);
    expect(file).toMatchObject({
      path: "res://player.gd",
      change: "changed",
      added_lines: 1,
      removed_lines: 1,
    });
    const changed = file?.lines.filter((line) => line.kind !== "same");
    expect(changed).toEqual([
      { kind: "removed", old_line: 4, new_line: 0, text: "const SPEED := 200.0" },
      { kind: "added", old_line: 0, new_line: 4, text: "const SPEED := 250.0" },
    ]);
    // Only a few lines around the change, not the whole file.
    expect(file?.lines.length).toBeLessThan(9);
  });

  test("does not count what the person changed afterwards", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://mine.txt", content: "by the AI" });
    await Bun.write(join(editor.projectPath, "mine.txt"), "by the person");
    const [file] = await getLastChanges(editor);
    expect(file).toMatchObject({ path: "res://mine.txt", change: "added" });
    expect(file?.lines.map((line) => line.text)).toEqual(["by the AI"]);
  });

  test("names the nodes of a scene, also when the scene is not saved", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Sprite2D", name: "Coin", parent_path: "Player" });
    const [added] = await getLastChanges(editor);
    expect(added?.path).toBe("res://main.tscn");
    expect(added?.nodes).toEqual([
      { change: "added", path: "Player/Coin", type: "Sprite2D", properties: [] },
    ]);

    await editor.callTool("set_properties", { node_path: "Player", properties: { position: [10, 5] } });
    const [changed] = await getLastChanges(editor);
    expect(changed?.nodes).toEqual([
      {
        change: "changed",
        path: "Player",
        type: "CharacterBody2D",
        properties: ["position: Vector2(100, 200) -> Vector2(10, 5)"],
      },
    ]);
  });

  test("says when only the order of the nodes changed", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Node2D", name: "Last" });
    await editor.callTool("move_node", { node_path: "Last", new_parent_path: ".", index: 0 });
    const [moved] = await getLastChanges(editor);
    expect(moved?.nodes).toHaveLength(1);
    expect(moved?.nodes[0]).toMatchObject({ change: "changed", path: "." });
    expect(moved?.nodes[0]?.properties[0]).toMatch(/^order of the children: .*Last -> Last, /);
  });

  test("shows a deleted file, and nothing for a step that changed nothing", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://gone.txt", content: "one\ntwo" });
    await editor.callTool("delete_file", { path: "res://gone.txt" });
    const [file] = await getLastChanges(editor);
    expect(file).toMatchObject({ path: "res://gone.txt", change: "deleted", removed_lines: 2 });
    await editor.callTool("execute_editor_script", { code: "return 1" });
    expect(await getLastChanges(editor)).toEqual([]);
  });

  test("finds files a script of the AI changed without naming them", async () => {
    if (!editor) return;
    await editor.callTool("execute_editor_script", {
      code: 'var folder := "res" + "://"\nvar file := FileAccess.open(folder + "hidden_name.txt", FileAccess.WRITE)\nfile.store_string("made by code")\nfile.close()\nreturn null',
    });
    const files = await getLastChanges(editor);
    expect(files.map((file) => file.path)).toEqual(["res://hidden_name.txt"]);
  });
});
