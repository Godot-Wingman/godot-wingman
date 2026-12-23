/**
 * Values as AIs write them, against a real, headless Godot editor. Every case here was once
 * answered with "ok" while Godot got something else: lists of points became zeros, a shape kept
 * its default size, a label stayed in the corner.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { ALL_TOOLSETS } from "../../server/src/tools/toolsets.ts";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

let editor: TestEditor | null = null;

const HOLDER_SCRIPT = `@tool
extends Node

@export var spots: Array[Vector2] = []
@export var scenes: Array[PackedScene] = []
@export var numbers: Array[int] = []
@export var anything: Array = []
`;

beforeAll(async () => {
  editor = await startTestEditor({
    initialToolsets: ALL_TOOLSETS.map((toolset) => toolset.name),
    prepareProject: async (projectPath) => {
      await Bun.write(join(projectPath, "holder.gd"), HOLDER_SCRIPT);
      // Without @tool the editor only holds a stand-in for the script, the usual case.
      await Bun.write(join(projectPath, "usual_holder.gd"), HOLDER_SCRIPT.replace("@tool\n", ""));
    },
  });
}, 240_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

function callTool(name: string, toolArguments: Record<string, unknown> = {}) {
  return (editor as TestEditor).callTool(name, toolArguments);
}

async function call(name: string, toolArguments: Record<string, unknown> = {}) {
  const outcome = await callTool(name, toolArguments);
  if (outcome.isError) {
    throw new Error(`${name}: ${outcome.text}`);
  }
  return outcome;
}

async function evaluate(code: string): Promise<unknown> {
  return parseJson<{ result: unknown }>(await call("execute_editor_script", { code })).result;
}

describe("lists of points and colors", () => {
  test("a polygon takes [[x, y], ...], a flat list and {x, y} objects", async () => {
    const square = [
      [-10, -20],
      [10, -20],
      [10, 20],
    ];
    await call("add_node", { type: "Polygon2D", name: "Shape1", properties: { polygon: square } });
    await call("add_node", { type: "Polygon2D", name: "Shape2", properties: { polygon: square.flat() } });
    await call("add_node", {
      type: "Line2D",
      name: "Shape3",
      properties: { points: square.map(([x, y]) => ({ x, y })) },
    });
    const wanted = "[(-10.0, -20.0), (10.0, -20.0), (10.0, 20.0)]";
    expect(
      await evaluate(
        'return [str(node("Shape1").polygon), str(node("Shape2").polygon), str(node("Shape3").points)]',
      ),
    ).toEqual([wanted, wanted, wanted]);
  });

  test("3D points inside a new resource are kept", async () => {
    const points = [
      [0, 1, 2],
      [3, 4, 5],
    ];
    await call("add_node", {
      type: "CollisionShape3D",
      name: "Hull",
      properties: { shape: { type: "ConvexPolygonShape3D", properties: { points } } },
    });
    expect(await evaluate('return str(node("Hull").shape.points)')).toBe(
      "[(0.0, 1.0, 2.0), (3.0, 4.0, 5.0)]",
    );
  });

  test("words among the numbers are refused and nothing changes", async () => {
    await call("add_node", { type: "Polygon2D", name: "Refused", properties: { polygon: [[1, 2]] } });
    for (const polygon of [["apple"], [[1, "apple"]], [1, 2, 3]]) {
      const outcome = await callTool("set_properties", { node_path: "Refused", properties: { polygon } });
      expect(outcome.isError).toBe(true);
    }
    const position = await callTool("set_properties", {
      node_path: "Refused",
      properties: { position: ["left", 4] },
    });
    expect(position.isError).toBe(true);
    expect(await evaluate('return str(node("Refused").polygon)')).toBe("[(1.0, 2.0)]");
  });
});

describe("lists of a script's own type", () => {
  test.each(["holder", "usual_holder"])(
    "Array[Vector2], [PackedScene], [int] are filled: %s",
    async (script) => {
      await callTool("delete_nodes", { node_paths: ["Holder"] });
      await call("add_node", { type: "Node", name: "Holder" });
      await call("attach_script", { node_path: "Holder", script_path: `res://${script}.gd` });
      await call("set_properties", {
        node_path: "Holder",
        properties: {
          spots: [
            [1, 2],
            [3, 4],
          ],
          scenes: ["res://main.tscn"],
          numbers: [1, 2],
          anything: [1, "two"],
        },
      });
      expect(
        await evaluate(
          'var holder = node("Holder")\nreturn [str(holder.spots), holder.scenes.size(), str(holder.numbers), holder.anything.size()]',
        ),
      ).toEqual(["[(1.0, 2.0), (3.0, 4.0)]", 1, "[1, 2]", 2]);
      const wrong = await callTool("set_properties", {
        node_path: "Holder",
        properties: { spots: ["apple"] },
      });
      expect(wrong.isError).toBe(true);
    },
  );
});

describe("new resources", () => {
  test('settings written next to "type" are used, and unknown ones are refused', async () => {
    await call("add_node", {
      type: "CollisionShape2D",
      name: "Box",
      properties: { shape: { type: "RectangleShape2D", size: [32, 48] } },
    });
    expect(await evaluate('return str(node("Box").shape.size)')).toBe("(32.0, 48.0)");
    const wrong = await callTool("set_properties", {
      node_path: "Box",
      properties: { shape: { type: "RectangleShape2D", siez: [32, 48] } },
    });
    expect(wrong.isError).toBe(true);
    expect(wrong.text).toContain("siez");
  });

  test("get_properties shows the settings of a resource that is not a file", async () => {
    const properties = await call("get_properties", { node_path: "Box" });
    expect(properties.text).toContain("Vector2(32, 48)");
  });
});

describe("anchors_preset", () => {
  test("really moves a control, when it is added and when it is changed", async () => {
    await call("add_node", { type: "CanvasLayer", name: "Hud" });
    await call("add_node", {
      type: "Label",
      name: "Centered",
      parent_path: "Hud",
      properties: { text: "You win!", anchors_preset: 8 },
    });
    await call("add_node", { type: "ColorRect", name: "Full", parent_path: "Hud" });
    await call("set_properties", { node_path: "Hud/Full", properties: { anchors_preset: 15 } });
    const sides = (path: string) =>
      `var c = node("${path}")\nreturn [c.anchor_left, c.anchor_top, c.anchor_right, c.anchor_bottom, c.offset_left < 0, c.offset_left + c.offset_right]`;
    expect(await evaluate(sides("Hud/Centered"))).toEqual([0.5, 0.5, 0.5, 0.5, true, 0]);
    expect(await evaluate(sides("Hud/Full"))).toEqual([0, 0, 1, 1, false, 0]);
    await evaluate(
      "undo_redo.get_history_undo_redo(undo_redo.get_object_history_id(scene_root)).undo()\nreturn 1",
    );
    expect(await evaluate('return node("Hud/Full").anchor_right')).toBe(0);
  });
});

describe("fields a tool does not know", () => {
  test("batch_edit names them instead of dropping them", async () => {
    const outcome = await callTool("batch_edit", {
      operations: [{ action: "add_node", type: "Node2D", name: "Lost", postion: [1, 2] }],
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("postion");
  });

  test("other tools name them too", async () => {
    const outcome = await callTool("add_node", { type: "Node2D", name: "Lost", parent: "Hud" });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("parent");
    expect(outcome.text).toContain("parent_path");
  });
});

describe("a menu scene", () => {
  test("fills the screen, like User Interface in the Scene dock", async () => {
    await call("create_scene", { path: "res://menu.tscn", root_type: "Control" });
    expect(await evaluate("return [scene_root.anchor_right, scene_root.anchor_bottom]")).toEqual([1, 1]);
    await call("open_scene", { path: "res://main.tscn" });
  });
});

describe("the view on screen", () => {
  test("follows the kind of scene that is created or opened", async () => {
    const shown =
      "return [editor.get_editor_viewport_2d().get_parent().is_visible_in_tree(), editor.get_editor_viewport_3d(0).get_parent().is_visible_in_tree()]";
    await call("create_scene", { path: "res://room.tscn", root_type: "Node3D" });
    await evaluate('editor.set_main_screen_editor("2D")\nreturn 1');
    await call("open_scene", { path: "res://main.tscn" });
    expect(await evaluate(shown)).toEqual([true, false]);
    await call("open_scene", { path: "res://room.tscn" });
    expect(await evaluate(shown)).toEqual([false, true]);
    await evaluate('editor.set_main_screen_editor("Script")\nreturn 1');
    await call("open_scene", { path: "res://main.tscn" });
    expect(await evaluate(shown)).toEqual([false, false]);
  });
});

describe("animations", () => {
  test("a position key takes [x, y]", async () => {
    await call("add_node", { type: "Node2D", name: "Mover" });
    await call("add_node", { type: "AnimationPlayer", name: "Animator" });
    const outcome = await callTool("create_animation", {
      node_path: "Animator",
      animation: "slide",
      length: 1,
      tracks: [
        {
          path: "Mover:position",
          keys: [
            { time: 0, value: [0, 0] },
            { time: 1, value: [50, 60] },
          ],
        },
      ],
    });
    expect(outcome.isError ? outcome.text : "").toBe("");
    expect(
      await evaluate('return str(node("Animator").get_animation("slide").track_get_key_value(0, 1))'),
    ).toBe("(50.0, 60.0)");
  });
});
