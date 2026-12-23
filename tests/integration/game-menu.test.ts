/**
 * Playing a game's menu: finding controls, clicking them and typing, checked by what the
 * game itself noticed and not by the answer of the tool.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

const MENU_SCRIPT = `extends Node2D

var clicked: Array[String] = []
var mouse_presses: Array = []

func _ready() -> void:
	for button in find_children("*", "BaseButton", true, false):
		button.pressed.connect(func() -> void: clicked.append(String(button.name)))

func _input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed:
		mouse_presses.append([event.position.x, event.position.y, event.button_index, event.double_click])
`;

const MENU_SCENE = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://menu.gd" id="1"]

[node name="Menu" type="Node2D"]
script = ExtResource("1")

[node name="Plain" type="Button" parent="."]
offset_left = 20.0
offset_top = 20.0
offset_right = 140.0
offset_bottom = 60.0
text = "Plain"

[node name="Layer" type="CanvasLayer" parent="."]
offset = Vector2(300, 200)
scale = Vector2(1.5, 1.5)

[node name="Moved" type="Button" parent="Layer"]
offset_left = 20.0
offset_top = 20.0
offset_right = 140.0
offset_bottom = 60.0
text = "Moved"

[node name="Screen" type="CanvasLayer" parent="."]

[node name="Off" type="Button" parent="Screen"]
offset_left = 20.0
offset_top = 100.0
offset_right = 140.0
offset_bottom = 140.0
disabled = true
text = "Off"

[node name="Hidden" type="Button" parent="Screen"]
visible = false
offset_left = 20.0
offset_top = 160.0
offset_right = 140.0
offset_bottom = 200.0
text = "Hidden"

[node name="Under" type="Button" parent="Screen"]
offset_left = 800.0
offset_top = 20.0
offset_right = 900.0
offset_bottom = 60.0
text = "Under"

[node name="Cover" type="ColorRect" parent="Screen"]
offset_left = 780.0
offset_top = 10.0
offset_right = 920.0
offset_bottom = 70.0

[node name="Away" type="Button" parent="Screen"]
offset_left = 5000.0
offset_top = 20.0
offset_right = 5100.0
offset_bottom = 60.0
text = "Away"

[node name="Title" type="Label" parent="Screen"]
offset_left = 800.0
offset_top = 100.0
offset_right = 900.0
offset_bottom = 130.0
text = "Start"

[node name="Start" type="Button" parent="Screen"]
offset_left = 800.0
offset_top = 140.0
offset_right = 900.0
offset_bottom = 180.0
text = "Start"

[node name="Box" type="SubViewportContainer" parent="Screen"]
offset_left = 800.0
offset_top = 400.0
offset_right = 1000.0
offset_bottom = 500.0

[node name="Inside" type="SubViewport" parent="Screen/Box"]
handle_input_locally = false
size = Vector2i(200, 100)

[node name="Boxed" type="Button" parent="Screen/Box/Inside"]
offset_left = 50.0
offset_top = 30.0
offset_right = 150.0
offset_bottom = 70.0
text = "Boxed"

[node name="Name" type="LineEdit" parent="Screen"]
offset_left = 20.0
offset_top = 220.0
offset_right = 240.0
offset_bottom = 260.0

[node name="Story" type="TextEdit" parent="Screen"]
offset_left = 20.0
offset_top = 280.0
offset_right = 240.0
offset_bottom = 400.0
`;

const CAMERA_SCENE = MENU_SCENE.replace(
  '[node name="Plain"',
  '[node name="Camera" type="Camera2D" parent="."]\nposition = Vector2(500, 300)\nzoom = Vector2(0.8, 0.8)\n\n[node name="Plain"',
);

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor({
    initialToolsets: ["core", "play", "input", "game_inspect", "debug"],
    async prepareProject(projectPath) {
      await Bun.write(join(projectPath, "menu.gd"), MENU_SCRIPT);
      await Bun.write(join(projectPath, "menu.tscn"), MENU_SCENE);
      await Bun.write(join(projectPath, "menu_with_camera.tscn"), CAMERA_SCENE);
    },
  });
}, 300_000);

afterAll(async () => {
  await editor?.callTool("stop_game");
  await editor?.stop();
}, 30_000);

async function runGameCode<Result>(testEditor: TestEditor, code: string): Promise<Result> {
  return parseJson<{ result: Result }>(await testEditor.callTool("execute_game_script", { code })).result;
}

for (const scene of ["menu.tscn", "menu_with_camera.tscn"]) {
  describe(`in ${scene}`, () => {
    test("the scene runs", async () => {
      if (!editor) return;
      await editor.callTool("stop_game");
      const started = await editor.callTool("run_game", { scene: `res://${scene}` });
      expect(started.text).not.toContain("ERROR");
    }, 60_000);

    test("click_ui_element presses the button, also in a moved and scaled layer", async () => {
      if (!editor) return;
      await editor.callTool("click_ui_element", { text: "plain" });
      await editor.callTool("click_ui_element", { node_path: "Layer/Moved" });
      expect(await runGameCode<string[]>(editor, "return scene.clicked")).toEqual(["Plain", "Moved"]);
    });

    test("click_ui_element finds the button under a title with the same text, and one in a SubViewport", async () => {
      if (!editor) return;
      await runGameCode(editor, "scene.clicked.clear()\nreturn true");
      await editor.callTool("click_ui_element", { text: "Start" });
      await editor.callTool("click_ui_element", { text: "Boxed" });
      expect(await runGameCode<string[]>(editor, "return scene.clicked")).toEqual(["Start", "Boxed"]);
    });

    test("click_ui_element says so when the control cannot be clicked", async () => {
      if (!editor) return;
      const reasons = {
        Off: "UI_ELEMENT_DISABLED",
        Hidden: "UI_ELEMENT_HIDDEN",
        Away: "UI_ELEMENT_OFF_SCREEN",
        Under: "UI_ELEMENT_COVERED",
      };
      for (const [name, reason] of Object.entries(reasons)) {
        const outcome = await editor.callTool("click_ui_element", { node_path: `Screen/${name}` });
        expect(outcome.isError).toBe(true);
        expect(outcome.text).toContain(reason);
      }
      expect((await editor.callTool("click_ui_element", { text: "Nowhere" })).isError).toBe(true);
    });

    test("a click in the middle of a listed rectangle presses that button", async () => {
      if (!editor) return;
      await runGameCode(editor, "scene.clicked.clear()\nreturn true");
      const { elements } = parseJson<{ elements: { path: string; rect: string; disabled?: boolean }[] }>(
        await editor.callTool("list_ui_elements"),
      );
      expect(elements.some((element) => element.path.endsWith("Hidden"))).toBe(false);
      expect(elements.find((element) => element.path.endsWith("Off"))?.disabled).toBe(true);
      for (const name of ["Plain", "Moved"]) {
        const rect = elements.find((element) => element.path.endsWith(name))?.rect ?? "";
        const [left = 0, top = 0, width = 0, height = 0] = (rect.match(/-?[\d.]+(?=[,)])/g) ?? []).map(
          Number,
        );
        const clicked = await editor.callTool("mouse_click", {
          position: [left + width / 2, top + height / 2],
        });
        expect(clicked.isError).toBe(false);
      }
      expect(await runGameCode<string[]>(editor, "return scene.clicked")).toEqual(["Plain", "Moved"]);
    });

    test("mouse_click sends the asked button and double click", async () => {
      if (!editor) return;
      await runGameCode(editor, "scene.mouse_presses.clear()\nreturn true");
      await editor.callTool("mouse_click", { position: [400, 30], button: "right" });
      await editor.callTool("mouse_click", { position: [410, 30], double: true });
      const presses = await runGameCode<[number, number, number, boolean][]>(
        editor,
        "return scene.mouse_presses",
      );
      expect(presses[0]?.slice(2)).toEqual([2, false]);
      expect(presses.at(-1)?.slice(2)).toEqual([1, true]);
    });

    test("type_text writes every character, also capitals, Turkish letters and new lines", async () => {
      if (!editor) return;
      await editor.callTool("click_ui_element", { node_path: "Screen/Name" });
      await editor.callTool("type_text", { text: "Ada, Işık & Çınar 42!" });
      expect(await runGameCode<string>(editor, 'return node("Screen/Name").text')).toBe(
        "Ada, Işık & Çınar 42!",
      );
      await editor.callTool("click_ui_element", { node_path: "Screen/Story" });
      await editor.callTool("type_text", { text: "one\ntwo" });
      expect(await runGameCode<string>(editor, 'return node("Screen/Story").text')).toBe("one\ntwo");
    });

    test("set_time_scale changes how fast game time passes", async () => {
      if (!editor) return;
      await editor.callTool("set_time_scale", { time_scale: 4 });
      const code = `var game_time := [0.0]
var add_time := func() -> void: game_time[0] += scene.get_process_delta_time()
tree.process_frame.connect(add_time)
await tree.create_timer(0.5, true, false, true).timeout
tree.process_frame.disconnect(add_time)
return game_time[0]`;
      const fast = await runGameCode<number>(editor, code);
      await editor.callTool("set_time_scale", { time_scale: 1 });
      expect(fast).toBeGreaterThan(1.4);
      expect(await runGameCode<number>(editor, code)).toBeLessThan(0.9);
    });
  });
}
