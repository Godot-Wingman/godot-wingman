/**
 * The one-time telemetry question in a real editor window. Needs a screen, like the other
 * windowed tests: GODOT_WINGMAN_WINDOWED=1 bun test tests/windowed
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

const isEnabled = process.env.GODOT_WINGMAN_WINDOWED === "1";
/** Instead of the 10 minutes after the first AI connects. */
const QUESTION_DELAY_SECONDS = 15;
let editor: TestEditor | null = null;

beforeAll(async () => {
  if (!isEnabled) {
    return;
  }
  process.env.GODOT_WINGMAN_TELEMETRY_DELAY_SECONDS = String(QUESTION_DELAY_SECONDS);
  editor = await startTestEditor({ windowed: true, askTelemetryQuestion: true });
  delete process.env.GODOT_WINGMAN_TELEMETRY_DELAY_SECONDS;
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

async function runInEditor<Result>(testEditor: TestEditor, code: string): Promise<Result> {
  const answer = await testEditor.requestEditor<{ result: Result }>("execute_script", { code });
  return answer.result;
}

describe("first run", () => {
  test("the Wingman tab is brought to the front once, so new people find it", async () => {
    if (!editor) return;
    const isShown = await runInEditor<boolean>(
      editor,
      'return editor.get_base_control().find_child("Wingman", true, false).is_visible_in_tree()',
    );
    expect(isShown).toBe(true);
    expect(await Bun.file(join(editor.projectPath, ".godot", "godot_wingman", "panel_shown")).exists()).toBe(
      true,
    );
  }, 60_000);
});

const IS_QUESTION_OPEN = [
  "for child in editor.get_base_control().get_children():",
  '\tif child is ConfirmationDialog and child.visible and child.title.begins_with("Help improve"):',
  "\t\treturn true",
  "return false",
].join("\n");

describe("telemetry question", () => {
  test("comes a while after the first AI connected, not at the start", async () => {
    if (!editor) return;
    expect(await runInEditor<boolean>(editor, IS_QUESTION_OPEN)).toBe(false);
    await Bun.sleep((QUESTION_DELAY_SECONDS + 2) * 1000);
    expect(await runInEditor<boolean>(editor, IS_QUESTION_OPEN)).toBe(true);
  }, 60_000);

  test("cannot be answered by accident while the person types or clicks in the editor", async () => {
    if (!editor) return;
    const state = await runInEditor<{ yesFocused: boolean; noFocused: boolean } | null>(
      editor,
      [
        "for child in editor.get_base_control().get_children():",
        '\tif child is ConfirmationDialog and child.visible and child.title.begins_with("Help improve"):',
        '\t\tvar state := {"yesFocused": child.get_ok_button().has_focus(), "noFocused": child.get_cancel_button().has_focus()}',
        "\t\t# What happens when the person clicks back into the editor.",
        "\t\tchild.get_parent().get_window().focus_entered.emit()",
        "\t\treturn state",
        "return null",
      ].join("\n"),
    );
    expect(state).toEqual({ yesFocused: false, noFocused: false });
    await Bun.sleep(500);
    expect(await runInEditor<boolean>(editor, IS_QUESTION_OPEN)).toBe(true);
    expect(await Bun.file(join(editor.homeDirectory, "telemetry.json")).exists()).toBe(false);
  }, 60_000);

  test("is shown once, fits on the screen, and nothing is saved before the person answers", async () => {
    if (!editor) return;
    const dialog = await runInEditor<{ title: string; fits: boolean; ok: string; cancel: string } | null>(
      editor,
      [
        "for child in editor.get_base_control().get_children():",
        '\tif child is ConfirmationDialog and child.visible and child.title.begins_with("Help improve"):',
        "\t\tvar screen_size := DisplayServer.screen_get_usable_rect(child.current_screen).size",
        '\t\treturn {"title": child.title, "fits": child.size.x <= screen_size.x and child.size.y <= screen_size.y, "ok": child.ok_button_text, "cancel": child.cancel_button_text}',
        "return null",
      ].join("\n"),
    );
    expect(dialog?.title).toBe("Help improve Godot Wingman?");
    expect(dialog?.fits).toBe(true);
    expect(dialog?.ok).toBe("Yes, share");
    expect(dialog?.cancel).toBe("No thanks");
    expect(await Bun.file(join(editor.homeDirectory, "telemetry.json")).exists()).toBe(false);
  }, 60_000);

  test("pressing Yes saves the choice and closes the window", async () => {
    if (!editor) return;
    await runInEditor(
      editor,
      [
        "for child in editor.get_base_control().get_children():",
        '\tif child is ConfirmationDialog and child.visible and child.title.begins_with("Help improve"):',
        "\t\tchild.get_ok_button().pressed.emit()",
        "return null",
      ].join("\n"),
    );
    await Bun.sleep(500);
    const saved = JSON.parse(await Bun.file(join(editor.homeDirectory, "telemetry.json")).text()) as {
      enabled?: boolean;
      errorReasons?: boolean;
    };
    expect(saved).toEqual({ enabled: true, errorReasons: true });
    expect(await runInEditor<boolean>(editor, IS_QUESTION_OPEN)).toBe(false);
  }, 60_000);

  test("the settings window shows the answer and changes it", async () => {
    if (!editor) return;
    const findBox = [
      'var dock: Node = editor.get_base_control().find_child("Wingman", true, false)',
      'for box in dock.find_children("*", "CheckBox", true, false):',
      '\tif box.text == "Share anonymous usage counts":',
      "\t\tvar window: Window = box.get_window()",
      "\t\twindow.about_to_popup.emit()",
    ];
    const boxState = (): Promise<{ checked: boolean; disabled: boolean } | null> =>
      runInEditor(
        editor as TestEditor,
        [
          ...findBox,
          '\t\treturn {"checked": box.button_pressed, "disabled": box.disabled}',
          "return null",
        ].join("\n"),
      );
    // The earlier test answered yes.
    expect(await boxState()).toEqual({ checked: true, disabled: false });
    await runInEditor(editor, [...findBox, "\t\tbox.button_pressed = false", "return null"].join("\n"));
    const saved = JSON.parse(await Bun.file(join(editor.homeDirectory, "telemetry.json")).text()) as {
      enabled?: boolean;
    };
    expect(saved.enabled).toBe(false);
    expect(await boxState()).toEqual({ checked: false, disabled: false });
  }, 60_000);

  test("a yes from before the error reasons is asked about them once, and No keeps the counts", async () => {
    if (!editor) return;
    const file = join(editor.homeDirectory, "telemetry.json");
    const consent = 'load("res://addons/godot_wingman/ui/telemetry_consent.gd")';
    const isNeeded = () =>
      runInEditor<boolean>(editor as TestEditor, `return ${consent}.is_question_needed()`);
    await Bun.write(file, JSON.stringify({ enabled: false }));
    expect(await isNeeded()).toBe(false);
    await Bun.write(file, JSON.stringify({ enabled: true, installId: "kept" }));
    expect(await isNeeded()).toBe(true);
    const title = await runInEditor<string | null>(
      editor,
      [
        `${consent}.ask_if_needed()`,
        "for child in editor.get_base_control().get_children():",
        '\tif child is ConfirmationDialog and child.is_in_group("godot_wingman_telemetry_question"):',
        "\t\tvar title: String = child.title",
        "\t\tchild.get_cancel_button().pressed.emit()",
        "\t\treturn title",
        "return null",
      ].join("\n"),
    );
    expect(title).toBe("Also share why things fail?");
    // Switched off with the command while the question is open: "No thanks" must not switch it on.
    const stateAfterNo = await runInEditor<boolean>(
      editor,
      [
        `var consent = ${consent}`,
        "var data := FileAccess.get_file_as_string(consent.get_file_path())",
        "consent.write_choice(true, false)",
        "var file := FileAccess.open(consent.get_file_path(), FileAccess.WRITE)",
        'file.store_string(JSON.stringify({"enabled": true}))',
        "file.close()",
        "var dialog = consent.new()",
        "consent.write_choice(false, false)",
        "dialog.canceled.emit()",
        "var is_on: bool = consent.read_choice() == consent.Choice.YES",
        "file = FileAccess.open(consent.get_file_path(), FileAccess.WRITE)",
        "file.store_string(data)",
        "file.close()",
        "return is_on",
      ].join("\n"),
    );
    expect(stateAfterNo).toBe(false);
    expect(JSON.parse(await Bun.file(file).text())).toEqual({
      enabled: true,
      installId: "kept",
      errorReasons: false,
    });
    expect(await isNeeded()).toBe(false);
  }, 60_000);
});
