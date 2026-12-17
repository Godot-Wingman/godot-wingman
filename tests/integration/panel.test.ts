/**
 * The panel's controls inside a real editor. A headless editor draws nothing, but it runs the
 * scripts, so this catches errors in them and checks what the panel shows to whom.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

let editor: TestEditor | null = null;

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
var events: Array = session.messages.map(func(message): return message["text"])
var settings_texts := []
for label in dock.find_children("*", "LineEdit", true, false):
	settings_texts.append(label.text)
var app_ids: Array = session.get_app_connection_ids()
dock.queue_free()
session.shut_down()
return {"empty": empty, "with_app": with_app, "events": events, "names": settings_texts, "app_ids": app_ids}
`;

describe("the panel", () => {
  test("shows the person's apps, and keeps Wingman AI's own connection out of them", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("execute_editor_script", { code });
    expect(outcome.isError ? outcome.text : "").toBe("");
    const { result } = JSON.parse(outcome.texts[0] ?? "{}") as {
      result: { empty: string[]; with_app: string[]; events: string[]; names: string[]; app_ids: number[] };
    };
    expect(result.empty).toContain("Connect AI apps");
    expect(result.empty).not.toContain("Everyone");
    expect(result.with_app).toContain("Everyone");
    expect(result.with_app).toContain("Claude Code");
    expect(result.with_app).toContain("+ Connect");
    expect(result.with_app).not.toContain("Wingman AI");
    expect(result.app_ids).toEqual([901]);
    expect(result.names).toContain("Claude Code");
    expect(result.names).not.toContain("Wingman AI");
    expect(result.events.join("\n")).not.toContain("Wingman AI");

    const logs = await editor.callTool("get_logs", { levels: ["error", "script_error"] });
    expect(logs.text).not.toContain("wingman_dock.gd");
    expect(logs.text).not.toContain("settings_window.gd");
    expect(logs.text).not.toContain("chat_view.gd");
    expect(logs.text).not.toContain("panel_style.gd");
  }, 90_000);
});
