import { beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { useTestProject } from "../helpers/test-project.ts";

describe("Scene instances", () => {
  const { ok, runInEditor, undo, editor } = useTestProject(async (path) => {
    await Bun.write(
      join(path, "unit.tscn"),
      `[gd_scene format=3]
[node name="Unit" type="Node2D" groups=["allies"]]
[node name="Child" type="Node2D" parent="."]
[connection signal="visibility_changed" from="." to="Child" method="hide"]
`,
    );
    const main = join(path, "main.tscn");
    const mainScene = await Bun.file(main).text();
    await Bun.write(
      main,
      `${mainScene.replace(
        '[node name="Main"',
        '[ext_resource type="PackedScene" path="res://unit.tscn" id="2"]\n[node name="Main"',
      )}\n[node name="Unit" parent="." instance=ExtResource("2")]\n`,
    );
  });
  async function fromDisk(expression: string) {
    await ok("save_scene");
    return runInEditor(`var m=ResourceLoader.load("res://main.tscn","",ResourceLoader.CACHE_MODE_IGNORE).instantiate()
var value=${expression}
m.free()
return value`);
  }
  test("set_layout_preset persists full_rect and undo", async () => {
    const initial = await runInEditor('return node("Label").get_rect()');
    await ok("set_layout_preset", { node_paths: ["Label"], preset: "full_rect", margin: 8 });
    expect(await fromDisk('m.get_node("Label").anchor_right')).toBe(1);
    await undo();
    expect(await runInEditor('return node("Label").get_rect()')).toBe(initial);
  });
  test("set_groups refuses to remove a group of the source scene", async () => {
    const outcome = await editor().callTool("set_groups", { node_path: "Unit", remove: ["allies"] });
    expect(outcome.text).toContain("GROUP_FROM_OTHER_SCENE");
    expect(await runInEditor('return node("Unit").is_in_group("allies")')).toBe(true);
  });
  test("set_groups refuses a node inside an instance", async () => {
    const outcome = await editor().callTool("set_groups", { node_path: "Unit/Child", add: ["enemy"] });
    expect(outcome.text).toContain("NOT_SAVED_HERE");
    expect(await runInEditor('return node("Unit/Child").is_in_group("enemy")')).toBe(false);
  });
  test("disconnect_signal refuses a connection of the source scene", async () => {
    const outcome = await editor().callTool("disconnect_signal", {
      from_node: "Unit",
      signal: "visibility_changed",
      method: "hide",
    });
    expect(outcome.text).toContain("CONNECTION_FROM_OTHER_SCENE");
  });
  test("disconnect_signal rejects ambiguous receivers", async () => {
    for (const to_node of ["Player", "Label"])
      await ok("connect_signal", { from_node: "Unit", signal: "tree_exited", to_node, method: "show" });
    const outcome = await editor().callTool("disconnect_signal", {
      from_node: "Unit",
      signal: "tree_exited",
      method: "show",
    });
    expect(outcome.isError).toBe(true);
  });
  test("set_resource_properties undo restores disk value", async () => {
    const path = "res://ball.tres";
    await ok("create_resource", { type: "CircleShape2D", path, properties: { radius: 13 } });
    await ok("set_resource_properties", { path, properties: { radius: 42 } });
    const disk = 'return ResourceLoader.load("res://ball.tres","",ResourceLoader.CACHE_MODE_IGNORE).radius';
    expect(await runInEditor(disk)).toBe(42);
    expect(
      await runInEditor(
        'var r=load("res://ball.tres")\nundo_redo.get_history_undo_redo(undo_redo.get_object_history_id(r)).undo()\nreturn r.radius',
      ),
    ).toBe(13);
    await ok("save_scene");
    expect(await runInEditor(disk)).toBe(13);
  });

  test("set_properties refuses a node inside an instance", async () => {
    const outcome = await editor().callTool("set_properties", {
      node_path: "Unit/Child",
      properties: { position: [71, 82] },
    });
    expect(outcome.text).toContain("NOT_SAVED_HERE");
    expect(await runInEditor('return node("Unit/Child").position')).toBe("Vector2(0, 0)");
  });
  test("set_layout_preset persists anchors below a Control", async () => {
    await ok("add_node", { type: "Control", name: "PanelRoot", properties: { size: [400, 300] } });
    await ok("add_node", {
      type: "Control",
      name: "Box",
      parent_path: "PanelRoot",
      properties: { size: [70, 50] },
    });
    await ok("set_layout_preset", {
      node_paths: ["PanelRoot/Box"],
      preset: "bottom_right",
      resize_mode: "keep_size",
      margin: 12,
    });
    expect(await runInEditor('return node("PanelRoot/Box").get_rect()')).toBe("Rect2(318, 238, 70, 50)");
    expect(await fromDisk('m.get_node("PanelRoot/Box").anchor_left')).toBe(1);
  });

  test("set_resource_properties detects unsavable imported texture", async () => {
    await runInEditor(`var img = Image.create(8,8,false,Image.FORMAT_RGBA8)
img.fill(Color.BLUE)
return img.save_png("res://sky.png")`);
    await ok("reimport_files", { paths: ["res://sky.png"] });
    const outcome = await editor().callTool("set_resource_properties", {
      path: "res://sky.png",
      properties: { resource_name: "Blue" },
    });
    expect(outcome.text).toContain("NOT_SAVABLE");
  });
});

describe("Control layout", () => {
  const { json, ok, runInEditor, undo, editor } = useTestProject();
  beforeAll(async () => {
    await ok("add_node", { type: "Control", name: "Holder", properties: { size: [500, 400] } });
    await ok("add_node", {
      type: "Control",
      parent_path: "Holder",
      name: "C",
      properties: { size: [120, 65] },
    });
    const args = { node_paths: ["Holder/C"], resize_mode: "keep_size", margin: 5 };
    await ok("set_layout_preset", { ...args, preset: "bottom_right" });
  });
  test("set_layout_preset undo restores bottom right anchors", async () => {
    const read =
      'var b=node("Holder/C")\nreturn [b.anchor_left,b.anchor_right,b.anchor_top,b.anchor_bottom,b.get_rect()]';
    const previous = await runInEditor(read);
    expect(previous).toEqual([1, 1, 1, 1, "Rect2(375, 330, 120, 65)"]);
    await ok("set_layout_preset", {
      node_paths: ["Holder/C"],
      resize_mode: "keep_size",
      margin: 5,
      preset: "top_left",
    });
    await undo();
    expect(await runInEditor(read)).toEqual(previous);
  });
  beforeAll(async () => {
    await ok("add_node", { type: "CanvasLayer", name: "HUD", properties: { offset: [300, 0] } });
    await ok("add_node", {
      type: "Button",
      name: "Start",
      parent_path: "HUD",
      properties: { position: [40, 80], size: [100, 50] },
    });
  });
  test("get_ui_layout reports offset CanvasLayer coordinates", async () => {
    expect(await runInEditor('return node("HUD/Start").get_global_transform_with_canvas().origin')).toBe(
      "Vector2(340, 80)",
    );
    expect((await json("get_ui_layout", { node_path: "HUD" })).layout[0]).toContain("340, 80");
  });
  test("set_layout_preset reports viewport coordinates", async () => {
    const outcome = await json("set_layout_preset", {
      node_paths: ["HUD/Start"],
      preset: "top_left",
      margin: 30,
      resize_mode: "keep_size",
    });
    expect(await runInEditor('return node("HUD/Start").get_global_transform_with_canvas().origin')).toBe(
      "Vector2(330, 30)",
    );
    expect(outcome.changed[0]).toContain("330, 30");
  });
  test("build_ui reports bad property without a runtime failure", async () => {
    const outcome = await editor().callTool("build_ui", {
      nodes: [{ type: "Button", name: "Play", properties: { no_such_property: 1 } }],
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("no_such_property");
  });
  test("set_main_screen switches to Game", async () => {
    await json("set_main_screen", { screen: "Game" });
    // From Godot 4.8 on, the main screens are docks.
    const isGameShown = await runInEditor(
      `if editor.has_method("get_dock_by_name"):
	return editor.call("get_dock_by_name", "Game").is_visible_in_tree()
return editor.get_editor_main_screen().get_children().any(func(screen): return "Wrapper" in screen.name and screen.visible)`,
    );
    expect(isGameShown).toBe(true);
    await ok("set_main_screen", { screen: "2D" });
  });
  test("set_properties undo reverts size and position with anchor preset", async () => {
    const read = 'return node("Holder/C").get_rect()';
    const previous = await runInEditor(read);
    await ok("set_properties", {
      node_path: "Holder/C",
      properties: { size: [200, 150], anchors_preset: 8 },
    });
    await undo();
    expect(await runInEditor(read)).toEqual(previous);
  });
  test("set_groups saves a legitimate underscore group", async () => {
    const outcome = await json("set_groups", { node_path: "Player", add: ["_squad"] });
    await ok("save_scene");
    expect(await Bun.file(join(editor().projectPath, "main.tscn")).text()).toContain("_squad");
    expect(outcome.groups).toContain("_squad");
  });
});

describe("Resources", () => {
  const { json, ok, runInEditor, editor } = useTestProject(async (path) => {
    await Bun.write(
      join(path, "hazard.tscn"),
      `[gd_scene format=3]
[sub_resource type="CircleShape2D" id="circle"]
radius = 22.0

[node name="Hazard" type="Area2D"]
position = Vector2(15, 31)
modulate = Color(1, 0, 0, 1)
[node name="Hit" type="CollisionShape2D" parent="."]
shape = SubResource("circle")
`,
    );
  });
  beforeAll(async () => {
    await ok("add_node", { type: "res://hazard.tscn", name: "Trap" });
  });
  test("reset_properties reverts instance color to source scene", async () => {
    const original = await runInEditor('return node("Trap").modulate');
    await ok("set_properties", { node_path: "Trap", properties: { modulate: "blue" } });
    expect(await runInEditor('return node("Trap").modulate')).not.toEqual(original);
    await ok("reset_properties", { node_path: "Trap", names: ["modulate"] });
    expect(await runInEditor('return node("Trap").modulate')).toBe(original);
  });
  test("set_resource_properties persists shape in an instanced scene", async () => {
    await ok("save_scene");
    const outcome = await editor().callTool("set_resource_properties", {
      node_path: "Trap/Hit",
      property: "shape",
      properties: { radius: 64 },
    });
    expect(outcome.text).toContain("NOT_SAVED_HERE");
  });
  test("create_resource does not claim an incompatible assignment", async () => {
    const outcome = await editor().callTool("create_resource", {
      type: "Gradient",
      assign_to: { node_path: "Player/CollisionShape2D", property: "shape" },
    });
    expect(outcome.text).toContain("INVALID_PROPERTY");
  });
  test("create_resource failing assignment leaves original file intact", async () => {
    const path = "res://original.tres";
    await ok("create_resource", { path, type: "CircleShape2D", properties: { radius: 31 } });
    const outcome = await editor().callTool("create_resource", {
      path,
      type: "Gradient",
      assign_to: { node_path: "Missing", property: "gradient" },
    });
    expect(outcome.isError).toBe(true);
    expect(
      await runInEditor(
        'return ResourceLoader.load("res://original.tres","",ResourceLoader.CACHE_MODE_IGNORE).get_class()',
      ),
    ).toBe("CircleShape2D");
  });
  test("get_dependencies reports binary scene users", async () => {
    await ok("create_resource", {
      type: "CircleShape2D",
      path: "res://shape.tres",
      assign_to: { node_path: "Player/CollisionShape2D", property: "shape" },
    });
    await ok("save_scene", { path: "res://level.scn" });
    expect((await json("get_dependencies", { path: "res://level.scn" })).uses).toContain("res://shape.tres");
    expect((await json("get_dependencies", { path: "res://shape.tres" })).used_by).toContain(
      "res://level.scn",
    );
  });
  test("set_resource_properties preserves valid color subfield on new material", async () => {
    await ok("create_resource", { type: "StandardMaterial3D", path: "res://red.tres" });
    await ok("set_resource_properties", {
      path: "res://red.tres",
      properties: { "albedo_color:g": 0, "albedo_color:b": 0 },
    });
    expect(
      await runInEditor(
        'return ResourceLoader.load("res://red.tres","",ResourceLoader.CACHE_MODE_IGNORE).albedo_color==Color.RED',
      ),
    ).toBe(true);
  });
});
