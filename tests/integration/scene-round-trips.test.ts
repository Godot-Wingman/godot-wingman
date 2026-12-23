import { beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { useTestProject } from "../helpers/test-project.ts";

describe("Scene and file round trips", () => {
  const { ok, editor, json, runInEditor } = useTestProject(async (path) => {
    await Bun.write(
      join(path, "room.tscn"),
      '[gd_scene format=3]\n[node name="Room" type="Node2D"]\n[node name="Wall" type="Node2D" parent="."]\n',
    );
  });
  test("get_scene_tree lists a node added inside an instanced scene", async () => {
    await ok("add_node", { type: "res://room.tscn", name: "Room" });
    await ok("add_node", { type: "Marker2D", name: "Exit", parent_path: "Room" });
    await ok("save_scene");
    expect(await runInEditor('return node("Room/Exit").owner==scene_root')).toBe(true);
    expect(await Bun.file(join(editor().projectPath, "main.tscn")).text()).toContain('[node name="Exit"');
    const listing = await json("get_scene_tree");
    expect(listing.tree).toContain("Exit");
  });
  test("add_node with global_position lands there under a moved parent", async () => {
    await ok("add_node", { type: "Node2D", name: "Base", properties: { position: [100, 50] } });
    await json("add_node", {
      type: "Node2D",
      name: "Point",
      parent_path: "Base",
      properties: { global_position: [200, 100] },
    });
    expect(await runInEditor('return node("Base/Point").global_position')).toBe("Vector2(200, 100)");
  });
  test("set_properties refuses position:z of a 2D node and changes nothing else", async () => {
    const outcome = await editor().callTool("set_properties", {
      node_path: "Player",
      properties: { visible: false, "position:z": 5 },
    });
    expect(await runInEditor('return node("Player").visible')).toBe(true);
    expect(outcome.isError).toBe(true);
  });
  test("open_scene refuses a script", async () => {
    const outcome = await editor().callTool("open_scene", { path: "res://player.gd" });
    expect((await json("get_editor_state")).edited_scene).toBe("res://main.tscn");
    expect(outcome.isError).toBe(true);
  });
  test("create_scene over the open scene shows and keeps the new one", async () => {
    const path = "res://replace.tscn";
    await ok("create_scene", { path, root_type: "Node2D", root_name: "Before" });
    const outcome = await editor().callTool("create_scene", {
      path,
      root_type: "Node3D",
      root_name: "After",
      overwrite: true,
    });
    expect(outcome.isError).toBe(false);
    const text = await Bun.file(join(editor().projectPath, "replace.tscn")).text();
    expect(text).toContain('name="After"');
    const current = await runInEditor("return str(scene_root.name)");
    await ok("save_scene");
    const saved = await Bun.file(join(editor().projectPath, "replace.tscn")).text();
    expect({ current, kept: saved.includes('name="After"') }).toEqual({ current: "After", kept: true });
  });
});

describe("Game time and mouse state", () => {
  const { ok, runInGame, editor } = useTestProject();
  beforeAll(async () => {
    await ok("run_game");
  }, 20000);
  test("a right click arrives with the right button mask", async () => {
    await runInGame(`root.size=Vector2i(640,480)
scene.set_meta("press_mask",-1)
var b=Button.new()
b.position=Vector2(20,50)
b.size=Vector2(150,60)
scene.add_child(b)
var current=scene
b.gui_input.connect(func(ev):
	if ev is InputEventMouseButton and ev.pressed:
		current.set_meta("press_mask",ev.button_mask))
await tree.process_frame`);
    await ok("mouse_click", { position: [75, 80], button: "right" });
    expect(await runInGame('return scene.get_meta("press_mask")')).toBe(2);
  });
  test("click_ui_element works in a paused game", async () => {
    await runInGame(`var b=Button.new()
b.name="Resume"
b.process_mode=Node.PROCESS_MODE_WHEN_PAUSED
b.position=Vector2(10,10)
b.size=Vector2(120,40)
b.toggle_mode=true
scene.add_child(b)
root.size=Vector2i(640,480)
await tree.process_frame`);
    await ok("pause_game", { paused: true });
    try {
      await ok("click_ui_element", { node_path: "Resume" });
      expect(await runInGame('return node("Resume").button_pressed')).toBe(true);
    } finally {
      await ok("pause_game", { paused: false });
    }
  });
  test("a sequence that waits many frames finishes in a slow game", async () => {
    await runInGame(`var b=Button.new()
b.name="Late"
b.position=Vector2(300,200)
b.size=Vector2(100,60)
b.toggle_mode=true
scene.add_child(b)
root.size=Vector2i(640,480)
Engine.max_fps=5`);
    try {
      const outcome = await editor().callTool("input_sequence", {
        steps: [
          { press: "key:Right" },
          { wait_frames: 120 },
          { release: "key:Right" },
          { mouse_click: [350, 230] },
        ],
      });
      const read = 'return [Input.is_action_pressed("ui_right"),node("Late").button_pressed]';
      const atReply = await runInGame(read);
      await runInGame("Engine.max_fps=0");
      await ok("wait_game", { frames: 50 });
      const later = await runInGame(read);
      if (outcome.isError) {
        expect(atReply).toEqual([false, false]);
        expect(later).toEqual([false, false]);
      } else expect(atReply).toEqual([false, true]);
    } finally {
      await runInGame("Engine.max_fps=0");
    }
  }, 40000);
  test("wait_game waits for all frames in a slow game", async () => {
    await runInGame("Engine.max_fps=5");
    try {
      const start = await runInGame("return Engine.get_process_frames()");
      const outcome = await editor().callTool("wait_game", { frames: 40 });
      const frames = await runInGame("return Engine.get_process_frames()");
      expect(outcome.isError).toBe(false);
      expect(frames - start).toBeGreaterThanOrEqual(40);
    } finally {
      await runInGame("Engine.max_fps=0");
    }
  }, 20000);
});
