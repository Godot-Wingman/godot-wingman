/**
 * Property values, property names and node paths the way AIs write them.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor();
  if (!editor) return;
  await editor.callTool("create_scene", {
    path: "res://values.tscn",
    root_type: "Node2D",
    root_name: "Main",
  });
  for (const [type, name] of [
    ["Sprite2D", "Picture"],
    ["CollisionShape2D", "Shape"],
    ["Label", "Title"],
    ["Button", "Play"],
    ["ColorRect", "Block"],
    ["Node2D", "Hero"],
  ]) {
    await editor.callTool("add_node", { type, name });
  }
  await editor.callTool("create_script", {
    path: "res://hero.gd",
    attach_to: "Hero",
    content:
      'extends Node2D\n\nenum Mode { IDLE, RUN }\n\n@export var mode: Mode\n@export_enum("Low", "High") var level := 0\n@export var target: Node2D\nvar secret := 3\n',
  });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

/** Sets one property and returns what Godot stored, or the error text. */
async function set(node: string, name: string, value: unknown): Promise<unknown> {
  const outcome = await (editor as TestEditor).callTool("set_properties", {
    node_path: node,
    properties: { [name]: value },
  });
  if (outcome.isError) return outcome.text;
  return Object.values(parseJson<{ changed: Record<string, unknown> }>(outcome).changed)[0];
}

describe("values", () => {
  test.each([
    ["Picture", "position", "100, 50", "Vector2(100, 50)"],
    ["Picture", "position", "(100, 51)", "Vector2(100, 51)"],
    ["Picture", "position", "[100, 52]", "Vector2(100, 52)"],
    ["Picture", "position", '{"x": 100, "y": 53}', "Vector2(100, 53)"],
    ["Picture", "position", "Vector2.ONE", "Vector2(1, 1)"],
    ["Picture", "z_index", "3.0", 3],
    ["Picture", "region_rect", [0, 0, 16, 17], "Rect2(0, 0, 16, 17)"],
    ["Picture", "region_rect", { position: [1, 2], size: [16, 18] }, "Rect2(1, 2, 16, 18)"],
    ["Picture", "region_rect", { x: 1, y: 2, width: 16, height: 19 }, "Rect2(1, 2, 16, 19)"],
    ["Block", "color", 'Color("#ff0000")', "Color(1, 0, 0, 1)"],
    ["Block", "color", 'Color("blue", 0.5)', "Color(0, 0, 1, 0.5)"],
    ["Block", "color", "Color.GREEN", "Color(0, 1, 0, 1)"],
    ["Shape", "shape", { class: "RectangleShape2D", size: [10, 12] }, { resource: "RectangleShape2D" }],
    ["Shape", "shape", "CircleShape2D.new()", { resource: "CircleShape2D" }],
    ["Hero", "target", "../Picture", { node: "Picture", class: "Sprite2D" }],
  ])("%s.%s = %p", async (node, name, value, stored) => {
    if (!editor) return;
    expect(await set(node, name, value)).toEqual(stored);
  });
});

describe("names of choices", () => {
  test.each([
    ["Title", "horizontal_alignment", "center", 1],
    ["Title", "horizontal_alignment", "HORIZONTAL_ALIGNMENT_RIGHT", 2],
    ["Title", "anchors_preset", "center", 8],
    ["Title", "anchors_preset", "PRESET_FULL_RECT", 15],
    ["Title", "anchors_preset", "Control.PRESET_CENTER_TOP", 5],
    ["Play", "size_flags_horizontal", "SIZE_EXPAND_FILL", 3],
    ["Play", "size_flags_horizontal", ["Expand", "Fill"], 3],
    ["Hero", "process_mode", "Always", 3],
    ["Hero", "mode", "RUN", 1],
    ["Hero", "level", "High", 1],
  ])("%s.%s = %p", async (node, name, value, stored) => {
    if (!editor) return;
    expect(await set(node, name, value)).toBe(stored);
  });

  test("a wrong choice lists the right ones", async () => {
    if (!editor) return;
    expect(await set("Title", "horizontal_alignment", "middle")).toContain("Center");
  });
});

describe("names of properties", () => {
  test.each([
    ["Picture", "position.x", 5],
    ["Shape", "shape.radius", 6],
    ["Shape", "shape/radius", 7],
  ])("%s %s", async (node, name, value) => {
    if (!editor) return;
    await set("Shape", "shape", "CircleShape2D");
    expect(await set(node, name, value)).toBe(value);
  });

  test("a variable without @export is explained", async () => {
    if (!editor) return;
    expect(await set("Hero", "secret", 4)).toContain("@export");
  });

  test("groups point to set_groups", async () => {
    if (!editor) return;
    expect(await set("Hero", "groups", ["enemies"])).toContain("set_groups");
  });

  test("the error says which property it is about", async () => {
    if (!editor) return;
    expect(await set("Picture", "position", "far away")).toContain("position:");
  });
});

describe("paths of nodes", () => {
  test.each(["Main/Picture", "/root/Main/Picture", "./Picture", "/root/Main"])("%s", async (path) => {
    if (!editor) return;
    expect(await set(path, "rotation", 1)).toBe(1);
  });

  test("a child with the name of the root wins", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Node2D", name: "Main" });
    const outcome = await editor.callTool("add_node", { type: "Node2D", name: "Inner", parent_path: "Main" });
    expect(outcome.text).toContain('"Main/Inner"');
    await editor.callTool("delete_nodes", { node_paths: ["Main"] });
  });
});

describe("unused fields filled in with empty values", () => {
  test("move_node with an empty parent only changes the order", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Node2D", name: "Inside", parent_path: "Hero" });
    await editor.callTool("add_node", { type: "Node2D", name: "Second", parent_path: "Hero" });
    await editor.callTool("move_node", { node_path: "Hero/Second", index: 0, new_parent_path: "" });
    const tree = (await editor.callTool("get_scene_tree", { node_path: "Hero" })).text;
    expect(tree).toContain("Second");
    expect(tree.indexOf("Second")).toBeLessThan(tree.indexOf("Inside"));
  });

  test("create_script with an empty attach_to does not give the root a script", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("create_script", {
      path: "res://alone.gd",
      base_type: "",
      content: "",
      attach_to: "",
    });
    expect(outcome.isError).toBe(false);
    expect(outcome.text).not.toContain("attached_to");
    const root = await editor.callTool("get_properties", { node_path: "." });
    expect(root.text).not.toContain("alone.gd");
  });

  test("batch_edit reads its operations the same way", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("batch_edit", {
      operations: [
        {
          action: "add_node",
          type: "Node2D",
          name: "Batch",
          parent_path: null,
          properties: '{"rotation": 1}',
        },
        { action: "set_properties", node_path: "Batch", properties: { "position.x": 4 } },
      ],
    });
    expect(outcome.isError).toBe(false);
  });
});

describe("code for the editor", () => {
  test.each([
    ["the functions a node has", 'return get_node("Picture").name + str(get_tree() == tree)', "Picturetrue"],
    ["blocks indented with spaces", "var sum := 0\nfor number in 4:\n    sum += number\nreturn sum", 6],
    ["a code fence", "```gdscript\nreturn 5\n```", 5],
    ["a script that extends Node", "extends Node\n\nfunc run():\n\treturn 7\n", 7],
  ])("%s", async (_name, code, result) => {
    if (!editor) return;
    const outcome = await editor.callTool("execute_editor_script", { code });
    expect(outcome.isError).toBe(false);
    expect(parseJson(outcome).result).toBe(result);
  });

  test("an EditorScript with _run()", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("execute_editor_script", {
      code: '@tool\nextends EditorScript\n\nfunc _run() -> void:\n\tprint("ran")\n',
    });
    expect(outcome.isError).toBe(false);
    expect(outcome.text).toContain("ran");
  });
});
