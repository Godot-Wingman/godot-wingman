/**
 * AIs also write files with their own file tools, and people with another editor. Godot looks for
 * such changes only when its window gets the focus, so the addon has to look itself.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor();
  await editor?.callTool("create_scene", {
    path: "res://outside.tscn",
    root_type: "Node2D",
    root_name: "Outside",
  });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

async function writeOutside(testEditor: TestEditor, name: string, text: string): Promise<void> {
  await Bun.write(join(testEditor.projectPath, name), text);
}

describe("scripts written outside Godot", () => {
  test("new classes are found at once in a project with many scripts, every time", async () => {
    if (!editor) return;
    for (let index = 0; index < 600; index += 1) {
      await writeOutside(editor, `many/script_${index}.gd`, `class_name Many${index}\nextends Node2D\n`);
    }
    for (let round = 0; round < 5; round += 1) {
      await writeOutside(editor, `late_${round}.gd`, `class_name Late${round}\nextends Node2D\n`);
      const outcome = await editor.callTool("add_node", { type: `Late${round}`, name: `Late${round}` });
      expect(outcome.text).toContain(`Late${round}`);
      expect(outcome.isError).toBe(false);
    }
    // A name that does not exist costs one look through the project, not a long wait.
    expect((await editor.callTool("add_node", { type: "NoSuchThing" })).text).toContain("UNKNOWN_TYPE");
  }, 60_000);

  test("a new class can be used at once", async () => {
    if (!editor) return;
    await writeOutside(editor, "outside_class.gd", "class_name OutsideClass\nextends Node\n");
    const outcome = await editor.callTool("create_script", {
      path: "res://uses_outside.gd",
      content: "extends Node\n\nvar other: OutsideClass\n",
    });
    expect(outcome.text).toContain('"valid":true');
    expect(outcome.isError).toBe(false);
  });

  test("a node of a new class can be added at once", async () => {
    if (!editor) return;
    await writeOutside(editor, "outside_enemy.gd", "class_name OutsideEnemy\nextends Node2D\n");
    const outcome = await editor.callTool("add_node", { type: "OutsideEnemy", name: "Enemy" });
    expect(outcome.isError).toBe(false);
  });

  test("validate_script reads the file, not what Godot remembers", async () => {
    if (!editor) return;
    await editor.callTool("create_script", { path: "res://broken_outside.gd", content: "extends Node\n" });
    await writeOutside(editor, "broken_outside.gd", "extends Node\nfunc (\n");
    expect((await editor.callTool("validate_script", { path: "res://broken_outside.gd" })).text).toContain(
      '"valid":false',
    );
    await writeOutside(editor, "broken_outside.gd", "extends Node\nvar fine := 1\n");
    expect((await editor.callTool("validate_script", { path: "res://broken_outside.gd" })).text).toContain(
      '"valid":true',
    );
  });

  test("a new exported variable can be set and read at once", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Node2D", name: "Mover" });
    await editor.callTool("create_script", {
      path: "res://mover.gd",
      content: "extends Node2D\n\n@export var speed := 1.0\n",
      attach_to: "Mover",
    });
    await editor.callTool("set_properties", { node_path: "Mover", properties: { speed: 4 } });
    await writeOutside(
      editor,
      "mover.gd",
      "extends Node2D\n\n@export var speed := 1.0\n@export var jump := 2.0\n",
    );
    const outcome = await editor.callTool("set_properties", { node_path: "Mover", properties: { jump: 7 } });
    expect(outcome.isError).toBe(false);
    const properties = (await editor.callTool("get_properties", { node_path: "Mover" })).text;
    expect(properties).toContain("jump: float = 7");
    expect(properties).toContain("speed: float = 4");
  });

  test("a script that does not parse is named as the reason", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Node2D", name: "Broken" });
    await editor.callTool("create_script", {
      path: "res://half_done.gd",
      content: "extends Node2D\n",
      attach_to: "Broken",
    });
    await writeOutside(editor, "half_done.gd", "extends Node2D\n@export var power := 1\nfunc (\n");
    const outcome = await editor.callTool("set_properties", {
      node_path: "Broken",
      properties: { power: 2 },
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("half_done.gd");
    expect(outcome.text).toContain("SCRIPT_HAS_ERRORS");
  });
});

describe("a scene file changed outside Godot", () => {
  const scene = (extra: string) =>
    `[gd_scene format=3]\n\n[node name="Level" type="Node2D"]\n\n[node name="Door" type="Node2D" parent="."]\n${extra}`;

  test("the answer says so, and open_scene shows the new file", async () => {
    if (!editor) return;
    await writeOutside(editor, "level.tscn", scene(""));
    await editor.callTool("open_scene", { path: "res://level.tscn" });
    await writeOutside(editor, "level.tscn", scene('\n[node name="Lamp" type="Node2D" parent="."]\n'));
    const missing = await editor.callTool("set_properties", {
      node_path: "Lamp",
      properties: { position: [1, 2] },
    });
    expect(missing.isError).toBe(true);
    expect(missing.text).toContain("SCENE_CHANGED_OUTSIDE");
    expect((await editor.callTool("open_scene", { path: "res://level.tscn" })).isError).toBe(false);
    const found = await editor.callTool("set_properties", {
      node_path: "Lamp",
      properties: { position: [1, 2] },
    });
    expect(found.isError).toBe(false);
  });
});
