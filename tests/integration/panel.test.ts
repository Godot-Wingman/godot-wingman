/**
 * The panel's controls inside a real editor. A headless editor draws nothing, but it runs the
 * scripts, so this catches errors in them and checks what the panel shows to whom.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

let editor: TestEditor | null = null;
const fakeHost = join(import.meta.dir, "..", "helpers", "fake-harness-host.ts").replaceAll("\\", "/");
const bunPath = process.execPath.replaceAll("\\", "/");

beforeAll(async () => {
  editor = await startTestEditor();
}, 240_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

const code = `
var dock_script := load("res://addons/godot_wingman/ui/wingman_dock.gd")
var session_script := load("res://addons/godot_wingman/session/wingman_session.gd")
var session = session_script.new(editor.get_base_control().get_tree(), "res://addons/godot_wingman")
session.messages.clear()
var dock = dock_script.new(session, "0.0.0")
editor.get_base_control().add_child(dock)
var button_texts := func() -> Array:
	var texts := []
	for button in dock.find_children("*", "Button", true, false):
		if button.is_visible_in_tree():
			texts.append(button.text)
	return texts
var empty: Array = button_texts.call()
session.add_connection(901, {"ai_client": "claude-code"})
session.add_connection(902, {"ai_client": "wingman-ai"})
await editor.get_base_control().get_tree().process_frame
var with_app: Array = button_texts.call()
dock._app_picker.open_list()
await editor.get_base_control().get_tree().process_frame
var choices := []
for button in dock._app_picker._list.find_children("*", "Button", true, false):
	choices.append(button.text)
dock._app_picker._popup.hide()
var events: Array = session.messages.map(func(message): return message["text"])
var settings_texts := []
for label in dock.find_children("*", "LineEdit", true, false):
	settings_texts.append(label.text)
var app_ids: Array = session.get_app_connection_ids()
var window: Window = dock._settings_window
var heights := []
for page in 3:
	window.open(page)
	await editor.get_base_control().get_tree().process_frame
	await editor.get_base_control().get_tree().process_frame
	heights.append(window.size.y - window.min_size.y)
window.hide()
dock.queue_free()
session.shut_down()
return {"empty": empty, "with_app": with_app, "choices": choices, "events": events, "names": settings_texts, "app_ids": app_ids, "heights": heights}
`;

describe("the panel", () => {
  test("shows the person's apps, and keeps Wingman AI's own connection out of them", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("execute_editor_script", { code });
    expect(outcome.isError ? outcome.text : "").toBe("");
    const { result } = JSON.parse(outcome.texts[0] ?? "{}") as {
      result: {
        empty: string[];
        with_app: string[];
        choices: string[];
        events: string[];
        names: string[];
        app_ids: number[];
        heights: number[];
      };
    };
    expect(result.empty).toContain("Connect AI apps");
    expect(result.empty).not.toContain("Everyone");
    // The name of the app the person talks to; the others are in the list behind it.
    expect(result.with_app).toContain("Claude Code");
    expect(result.with_app).not.toContain("Everyone");
    expect(result.choices).toEqual(["Claude Code", "Everyone", "+ Connect another app"]);
    expect(result.app_ids).toEqual([901]);
    // No settings page may stretch the window (wrapping text once made it three screens tall).
    expect(result.heights).toEqual([0, 0, 0]);
    expect(result.names).toContain("Claude Code");
    expect(result.names).not.toContain("Wingman AI");
    expect(result.events.join("\n")).not.toContain("Wingman AI");

    const logs = await editor.callTool("get_logs", { levels: ["error", "script_error"] });
    expect(logs.text).not.toContain("addons/godot_wingman");
    expect(logs.text).not.toContain("wingman_dock.gd");
    expect(logs.text).not.toContain("settings_window.gd");
    expect(logs.text).not.toContain("chat_view.gd");
    expect(logs.text).not.toContain("panel_style.gd");
  }, 90_000);

  test("Wingman AI answers, shows its steps, asks, and keeps the person's key out of the project", async () => {
    if (!editor) return;
    const conversationCode = `
var dock_script := load("res://addons/godot_wingman/ui/wingman_dock.gd")
var session_script := load("res://addons/godot_wingman/session/wingman_session.gd")
var session = session_script.new(editor.get_base_control().get_tree(), "res://addons/godot_wingman")
var dock = dock_script.new(session, "0.0.0")
editor.get_base_control().add_child(dock)
var ai = dock._wingman_ai
var view = dock._wingman_page
dock.open_tab(1)
ai.program_override = {"command": "${bunPath}", "arguments": PackedStringArray(["${fakeHost}"]), "version": "0.1.0"}
var old_problem: String = ai.get_program_problem()
ai.program_override["version"] = "0.5.0"
view._refresh()
var first_screen: bool = view._first_screen.visible
ai.start()
ai.save_api_key("openrouter", "sk-test-not-a-real-key")
ai.set_mode("confirm")
ai.send("add a camera")
var poll_until := func(done: Callable) -> void:
	for attempt in range(200):
		ai._process(0.0)
		if done.call():
			return
		OS.delay_msec(25)
await poll_until.call(func() -> bool: return ai.items.any(func(item): return item["type"] == "question"))
var working_while_asking: bool = ai.is_working
var question_index := -1
for index in ai.items.size():
	if ai.items[index]["type"] == "question":
		question_index = index
ai.answer_question(question_index, true)
await poll_until.call(func() -> bool: return not ai.is_working)
ai.load_models()
await poll_until.call(func() -> bool: return not ai.models.is_empty())
await editor.get_base_control().get_tree().process_frame
await editor.get_base_control().get_tree().process_frame
var labels := []
for label in view.find_children("*", "Label", true, false):
	labels.append(label.text)
var saved := FileAccess.get_file_as_string("res://.godot/godot_wingman/wingman_ai.json")
var outcome := {"old_problem": old_problem, "first_screen": first_screen, "working_while_asking": working_while_asking,
	"items": ai.items.map(func(item): return "%s %s" % [item["type"], item.get("text", item.get("answer", item.get("status", "")))]),
	"labels": labels, "saved_has_key": saved.contains("sk-test"), "models": view._model_button.item_count,
	"mode": session.get_app_mode("wingman-ai")}
ai.save_api_key("", "")
ai.shut_down()
dock.queue_free()
session.shut_down()
return outcome
`;
    const outcome = await editor.callTool("execute_editor_script", { code: conversationCode });
    expect(outcome.isError ? outcome.text : "").toBe("");
    const { result } = JSON.parse(outcome.texts[0] ?? "{}") as {
      result: {
        old_problem: string;
        first_screen: boolean;
        working_while_asking: boolean;
        items: string[];
        labels: string[];
        saved_has_key: boolean;
        models: number;
        mode: string;
      };
    };
    expect(result.old_problem).toBe("too old");
    expect(result.first_screen).toBe(true);
    expect(result.working_while_asking).toBe(true);
    expect(result.items).toEqual([
      "person add a camera",
      "ai model=opencode/deepseek-v4.1-flash-free mode=confirm environment=OPENROUTER_API_KEY\nI will look at the scene first.",
      "tool completed",
      "question yes",
      "ai allowed=true",
    ]);
    expect(result.labels.some((label) => label.startsWith("Added a node: Camera2D"))).toBe(true);
    expect(result.labels.some((label) => label.startsWith("You said yes: git status"))).toBe(true);
    expect(result.saved_has_key).toBe(false);
    // The listed model, the chosen one, the separator and "My own API key...".
    expect(result.models).toBe(4);
    expect(result.mode).toBe("confirm");

    const logs = await editor.callTool("get_logs", { levels: ["error", "script_error"] });
    expect(logs.text).not.toContain("addons/godot_wingman");
  }, 90_000);

  test("Start downloads OpenCode first when it is not on the computer", async () => {
    if (!editor) return;
    const downloadCode = `
var dock_script := load("res://addons/godot_wingman/ui/wingman_dock.gd")
var session_script := load("res://addons/godot_wingman/session/wingman_session.gd")
DirAccess.remove_absolute("res://.godot/godot_wingman/wingman_ai.json")
var session = session_script.new(editor.get_base_control().get_tree(), "res://addons/godot_wingman")
var dock = dock_script.new(session, "0.0.0")
editor.get_base_control().add_child(dock)
var ai = dock._wingman_ai
var view = dock._wingman_page
ai.program_override = {"command": "${bunPath}", "arguments": PackedStringArray(["${fakeHost}", "missing-engine"]), "version": "0.5.0"}
var poll_until := func(done: Callable) -> void:
	for attempt in range(200):
		ai._process(0.0)
		if done.call():
			return
		OS.delay_msec(25)
ai.check_engine()
await poll_until.call(func() -> bool: return ai.engine.has("installed"))
view._refresh()
var button_before: String = view._start_button.text
view._start_button.pressed.emit()
await poll_until.call(func() -> bool: return ai.is_started)
var outcome := {"before": button_before, "started": ai.is_started, "percent": ai.downloaded_percent}
ai.shut_down()
dock.queue_free()
session.shut_down()
return outcome
`;
    const outcome = await editor.callTool("execute_editor_script", { code: downloadCode });
    expect(outcome.isError ? outcome.text : "").toBe("");
    const { result } = JSON.parse(outcome.texts[0] ?? "{}") as {
      result: { before: string; started: boolean; percent: number };
    };
    expect(result.before).toBe("Download and start (82 MB)");
    expect(result.started).toBe(true);
    expect(result.percent).toBe(50);
  }, 90_000);
});

describe("the version notice", () => {
  test("names the part that is behind: the program, the running AI app or the panel", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("execute_editor_script", {
      code: `
var notice := load("res://addons/godot_wingman/ui/version_notice.gd")
return {
	"same": notice.describe("0.6.0", "0.6.0", PackedStringArray(["0.6.0", ""])),
	"no_program": notice.describe("0.6.0", "", PackedStringArray()),
	"only_panel_updated": notice.describe("0.6.0", "0.5.0", PackedStringArray(["0.5.0"])),
	"app_not_restarted": notice.describe("0.6.0", "0.6.0", PackedStringArray(["0.5.0", "0.5.0"])),
	"only_program_updated": notice.describe("0.6.0", "0.10.0", PackedStringArray(["0.10.0"])),
}`,
    });
    expect(outcome.isError ? outcome.text : "").toBe("");
    const { result } = JSON.parse(outcome.texts[0] ?? "{}") as {
      result: Record<string, { text: string; is_program_old: boolean }>;
    };
    expect(result.same?.text).toBe("");
    expect(result.no_program?.text).toBe("");
    expect(result.only_panel_updated?.is_program_old).toBe(true);
    expect(result.only_panel_updated?.text).toContain("Update the program, then restart your AI app.");
    expect(result.app_not_restarted?.is_program_old).toBe(false);
    expect(result.app_not_restarted?.text).toContain("older Godot Wingman 0.5.0. Restart that app");
    expect(result.only_program_updated?.is_program_old).toBe(false);
    expect(result.only_program_updated?.text).toContain("it also restarts Godot");
  });
});
