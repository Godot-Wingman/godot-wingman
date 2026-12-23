/**
 * Smoke tests with a real editor window: what headless tests cannot show. Screenshots,
 * renders, the Godot Wingman panel, the approval dialog and a game in its own window.
 *
 * They need a screen, so they only run when GODOT_WINGMAN_WINDOWED=1 is set:
 *   GODOT_WINGMAN_WINDOWED=1 bun test tests/windowed
 * On Linux CI they run inside a virtual screen (xvfb-run).
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

const isEnabled = process.env.GODOT_WINGMAN_WINDOWED === "1";
let editor: TestEditor | null = null;

beforeAll(async () => {
  if (!isEnabled) {
    return;
  }
  editor = await startTestEditor({
    windowed: true,
    initialToolsets: ["core", "scene", "viewport", "filesystem", "play", "game_inspect"],
  });
}, 300_000);

afterAll(async () => {
  await editor?.callTool("stop_game");
  await editor?.stop();
}, 30_000);

/** Runs GDScript in the editor without going through the tools (and their approval). */
async function runInEditor<Result>(testEditor: TestEditor, code: string): Promise<Result> {
  const answer = await testEditor.requestEditor<{ result: Result }>("execute_script", { code });
  return answer.result;
}

describe("seeing the editor", () => {
  test("take_editor_screenshot works, also when the editor has been idle", async () => {
    if (!editor) return;
    const first = await editor.callTool("take_editor_screenshot", { max_size: 640 });
    expect(first.isError).toBe(false);
    expect(first.imageCount).toBe(1);
    // An idle editor draws no new frames; the screenshot must not wait for one forever.
    await Bun.sleep(2000);
    const second = await editor.callTool("take_editor_screenshot", { max_size: 640 });
    expect(second.imageCount).toBe(1);
  }, 30_000);

  test("set_main_screen shows every screen", async () => {
    if (!editor) return;
    for (const [screen, titles] of [
      ["3D", ["3D"]],
      ["Script", ["Script"]],
      ["Game", ["Game"]],
      ["AssetLib", ["AssetLib", "Asset Store"]],
      ["2D", ["2D"]],
    ] as const) {
      const switched = await editor.callTool("set_main_screen", { screen });
      expect(switched.text).not.toContain("SCREEN_NOT_SHOWN");
      expect(switched.isError).toBe(false);
      const shown = await runInEditor<string[]>(
        editor,
        `var shown := []
if editor.has_method("get_dock_by_name"):
	for title in ["2D", "3D", "Script", "Game", "Asset Store"]:
		if editor.call("get_dock_by_name", title).is_visible_in_tree():
			shown.append(title)
	return shown
for button in editor.get_base_control().find_children("*", "Button", true, false):
	if button.toggle_mode and button.button_pressed and button.text in ["2D", "3D", "Script", "Game", "AssetLib", "Asset Store"]:
		shown.append(button.text)
return shown`,
      );
      expect(shown).toHaveLength(1);
      expect(titles as readonly string[]).toContain(shown[0] ?? "");
    }
  }, 30_000);

  test("render_view renders the open scene", async () => {
    if (!editor) return;
    const render = await editor.callTool("render_view", { width: 480, height: 270 });
    expect(render.isError).toBe(false);
    expect(render.imageCount).toBe(1);
  }, 30_000);

  test("render_view shows what is not saved yet", async () => {
    if (!editor) return;
    await editor.callTool("create_scene", { path: "res://render.tscn", root_type: "Node3D" });
    const render = async () =>
      (await editor?.requestEditor<{ data_base64: string }>("render_view", { node_path: ".", view: "front" }))
        ?.data_base64;
    const emptyPicture = await render();
    const added = await editor.callTool("add_node", {
      type: "MeshInstance3D",
      name: "Box",
      properties: { mesh: "BoxMesh" },
    });
    expect(added.isError).toBe(false);
    expect(await render()).not.toBe(emptyPicture);
    const logs = await editor.callTool("get_logs", { levels: ["error"] });
    expect(logs.text).not.toContain("duplicat");
    await editor.callTool("save_scene");
    await editor.callTool("open_scene", { path: "res://main.tscn" });
  }, 60_000);

  test("the Godot Wingman panel is in the editor", async () => {
    if (!editor) return;
    const found = await runInEditor<boolean>(
      editor,
      'return editor.get_base_control().find_child("Wingman", true, false) != null',
    );
    expect(found).toBe(true);
  });
});

describe("approval dialog", () => {
  test("shows the change, fits on the screen, and can allow a tool for the session", async () => {
    if (!editor) return;
    await editor.requestEditor("set_editor_permission_mode", { mode: "confirm" });
    try {
      const pendingWrite = editor.callTool("write_file", {
        path: "res://notes/approved.txt",
        content: "first line\nsecond line",
      });
      await Bun.sleep(1500);
      const dialog = await runInEditor<{ fits: boolean; has_text_box: boolean; title: string } | null>(
        editor,
        [
          "for child in editor.get_base_control().get_children():",
          "\tif child is ConfirmationDialog and child.visible:",
          "\t\tvar screen_size := DisplayServer.screen_get_usable_rect(child.current_screen).size",
          '\t\tvar text_boxes := child.find_children("*", "TextEdit", true, false)',
          '\t\tvar result := {"fits": child.size.x <= screen_size.x and child.size.y <= screen_size.y, "has_text_box": not text_boxes.is_empty(), "title": child.title}',
          '\t\tchild.custom_action.emit(&"allow_for_session")',
          "\t\treturn result",
          "return null",
        ].join("\n"),
      );
      expect(dialog?.fits).toBe(true);
      expect(dialog?.has_text_box).toBe(true);
      const written = await pendingWrite;
      expect(written.isError).toBe(false);

      // Allowed for the session: the next call does not ask again.
      const second = await editor.callTool("write_file", { path: "res://notes/second.txt", content: "ok" });
      expect(second.isError).toBe(false);
    } finally {
      await editor.requestEditor("set_editor_permission_mode", { mode: "full" });
    }
  }, 60_000);
});

describe("playing in a window", () => {
  test("take_game_screenshot captures the running game", async () => {
    if (!editor) return;
    const started = await editor.callTool("run_game");
    expect(started.isError).toBe(false);
    const screenshot = await editor.callTool("take_game_screenshot", { max_size: 480 });
    expect(screenshot.isError).toBe(false);
    expect(screenshot.imageCount).toBe(1);
    await editor.callTool("stop_game");
  }, 120_000);

  test("capture_frames takes pictures at the times it names", async () => {
    if (!editor) return;
    await editor.callTool("run_game");
    const capture = await editor.callTool("capture_frames", {
      count: 3,
      interval_seconds: 0.2,
      max_size: 256,
    });
    await editor.callTool("stop_game");
    expect(capture.imageCount).toBe(3);
    const times = capture.texts.map((text) => Number(/t = ([\d.]+)s/.exec(text)?.[1]));
    expect(times[0]).toBe(0);
    // Godot's timers count whole frames, so one can end up to a frame early.
    expect(times[1]).toBeGreaterThanOrEqual(0.15);
    expect(times[2]).toBeGreaterThanOrEqual(0.3);
  }, 120_000);
});
