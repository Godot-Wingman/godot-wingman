/**
 * The one-time telemetry question in a real editor window. Needs a screen, like the other
 * windowed tests: GODOT_WINGMAN_WINDOWED=1 bun test tests/windowed
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

const isEnabled = process.env.GODOT_WINGMAN_WINDOWED === "1";
let editor: TestEditor | null = null;

beforeAll(async () => {
  if (!isEnabled) {
    return;
  }
  editor = await startTestEditor({ windowed: true, askTelemetryQuestion: true });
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

describe("telemetry question", () => {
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
    };
    expect(saved.enabled).toBe(true);
    const stillOpen = await runInEditor<boolean>(
      editor,
      [
        "for child in editor.get_base_control().get_children():",
        '\tif child is ConfirmationDialog and child.visible and child.title.begins_with("Help improve"):',
        "\t\treturn true",
        "return false",
      ].join("\n"),
    );
    expect(stillOpen).toBe(false);
  }, 60_000);

  test("the Settings menu shows the answer and changes it", async () => {
    if (!editor) return;
    const menuState = (): Promise<{ checked: boolean; disabled: boolean } | null> =>
      runInEditor(
        editor as TestEditor,
        [
          'for button in editor.get_base_control().find_child("Wingman", true, false).find_children("*", "MenuButton", true, false):',
          "\tvar popup: PopupMenu = button.get_popup()",
          "\tfor index in popup.item_count:",
          '\t\tif popup.get_item_text(index) == "Share anonymous usage counts":',
          "\t\t\tpopup.about_to_popup.emit()",
          '\t\t\treturn {"checked": popup.is_item_checked(index), "disabled": popup.is_item_disabled(index)}',
          "return null",
        ].join("\n"),
      );
    // The earlier test answered yes.
    expect(await menuState()).toEqual({ checked: true, disabled: false });
    await runInEditor(
      editor,
      [
        'for button in editor.get_base_control().find_child("Wingman", true, false).find_children("*", "MenuButton", true, false):',
        "\tvar popup: PopupMenu = button.get_popup()",
        "\tfor index in popup.item_count:",
        '\t\tif popup.get_item_text(index) == "Share anonymous usage counts":',
        "\t\t\tpopup.index_pressed.emit(index)",
        "return null",
      ].join("\n"),
    );
    const saved = JSON.parse(await Bun.file(join(editor.homeDirectory, "telemetry.json")).text()) as {
      enabled?: boolean;
    };
    expect(saved.enabled).toBe(false);
    expect(await menuState()).toEqual({ checked: false, disabled: false });
  }, 60_000);
});
