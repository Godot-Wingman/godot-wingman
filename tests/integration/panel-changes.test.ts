/**
 * The parts of the panel that show what the AIs changed, and the saved checkpoints, with the
 * clicks a person makes. A headless editor has no panel of its own, so the tests add one that
 * uses the addon's real session.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor({ initialToolsets: ["core", "scene", "inspector", "script", "filesystem"] });
  await editor?.requestEditor("execute_script", {
    code: [
      "var base := editor.get_base_control()",
      'for plugin in base.get_tree().root.find_children("*", "EditorPlugin", true, false):',
      '\tif plugin.get_script() != null and plugin.get_script().resource_path == "res://addons/godot_wingman/plugin.gd":',
      '\t\tvar dock: Control = load("res://addons/godot_wingman/ui/wingman_dock.gd").new(plugin._session, "0.0.0")',
      "\t\tbase.add_child(dock)",
      "\t\tdock.size = Vector2(240, 900)",
      "\t\treturn true",
      "return false",
    ].join("\n"),
  });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

/** Runs GDScript with `dock` (the panel), `texts` (visible texts below a control) and `press`. */
async function runInPanel<Result>(testEditor: TestEditor, lines: string[]): Promise<Result> {
  const code = [
    'var dock: Control = editor.get_base_control().find_child("Wingman", true, false)',
    "var tree := dock.get_tree()",
    "var texts := func(parent: Node) -> Array:",
    "\tvar found := []",
    '\tfor control in parent.find_children("*", "Control", true, false):',
    '\t\tif control.is_visible_in_tree() and (control is Label or control is Button or control is LinkButton) and control.text != "":',
    "\t\t\tfound.append(control.text)",
    "\t\telif control is RichTextLabel and control.is_visible_in_tree():",
    "\t\t\tfound.append(control.get_parsed_text())",
    "\treturn found",
    "var press := func(parent: Node, text: String) -> bool:",
    '\tfor button in parent.find_children("*", "BaseButton", true, false):',
    "\t\tif button.is_visible_in_tree() and not button.disabled and button.text == text:",
    "\t\t\tbutton.pressed.emit()",
    "\t\t\treturn true",
    "\treturn false",
    "var dialog_text := func() -> String:",
    "\tfor dialog in editor.get_base_control().get_children():",
    "\t\tif dialog is AcceptDialog and dialog.visible and not dialog.is_queued_for_deletion():",
    "\t\t\treturn dialog.dialog_text",
    '\treturn ""',
    "var confirm_dialog := func() -> void:",
    "\tfor dialog in editor.get_base_control().get_children():",
    "\t\tif dialog is AcceptDialog and dialog.visible and not dialog.is_queued_for_deletion():",
    "\t\t\tdialog.confirmed.emit()",
    "for frame in 3: await tree.process_frame",
    ...lines,
  ].join("\n");
  const answer = await testEditor.requestEditor<{ result: Result }>("execute_script", { code });
  return answer.result;
}

const ownConversation = 'dock.open_chat_with(dock._session.activity.back()["connection_id"])';
const settle = "for frame in 4: await tree.process_frame";

/** Waits until going back is done: it reloads scenes, which takes some frames. */
const waitForGoingBack = [
  "for frame in 600:",
  "\tawait tree.process_frame",
  "\tif frame > 10 and not dock._session.is_going_back: break",
];

describe("changes in the chat", () => {
  test("a change is one line, and a click shows the old and the new code", async () => {
    if (!editor) return;
    await editor.callTool("edit_script", { path: "res://player.gd", old_text: "200.0", new_text: "250.0" });
    const shown = await runInPanel<{
      closed: string[];
      pressed: boolean;
      open: string[];
      closed_again: string[];
    }>(editor, [
      ownConversation,
      settle,
      "var closed: Array = texts.call(dock._chat_view._thread_list)",
      'var pressed: bool = press.call(dock._chat_view._thread_list, "player.gd")',
      settle,
      "var open: Array = texts.call(dock._chat_view._thread_list)",
      'press.call(dock._chat_view._thread_list, "player.gd")',
      settle,
      'return {"closed": closed, "pressed": pressed, "open": open, "closed_again": texts.call(dock._chat_view._thread_list)}',
    ]);
    expect(shown.closed).toContain("player.gd");
    expect(shown.closed).toContain("+1");
    expect(shown.closed).toContain("−1");
    expect(shown.closed).not.toContain("Open file");
    expect(shown.pressed).toBe(true);
    expect(shown.open.join("\n")).toContain("4 − \nconst SPEED := 200.0");
    expect(shown.open.join("\n")).toContain("4 + \nconst SPEED := 250.0");
    expect(shown.open).toContain("Open file");
    expect(shown.open).toContain("Go back to before this");
    expect(shown.closed_again).not.toContain("Open file");
  });

  test("a change of a scene names the nodes", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Sprite2D", name: "Coin", parent_path: "Player" });
    const shown = await runInPanel<string[]>(editor, [
      ownConversation,
      settle,
      'press.call(dock._chat_view._thread_list, "main.tscn")',
      settle,
      "return texts.call(dock._chat_view._thread_list)",
    ]);
    expect(shown).toContain("1 node");
    expect(shown.join("\n")).toContain("+ Player/Coin");
    expect(shown).toContain("Sprite2D");
  });

  test("an open change stays open when the chat is drawn again", async () => {
    if (!editor) return;
    const shown = await runInPanel<string[]>(editor, [
      ownConversation,
      settle,
      "dock._session.messages_changed.emit()",
      settle,
      "var shown: Array = texts.call(dock._chat_view._thread_list)",
      // Closed again: an open one would keep the next test's run from being folded.
      'press.call(dock._chat_view._thread_list, "main.tscn")',
      "return shown",
    ]);
    expect(shown).toContain("Open file");
  });

  test("a long run of changes is folded, and opens with a click", async () => {
    if (!editor) return;
    for (const number of [1, 2, 3, 4, 5]) {
      await editor.callTool("write_file", { path: `res://fold/file_${number}.txt`, content: `${number}` });
    }
    const shown = await runInPanel<{ folded: string[]; unfolded: string[] }>(editor, [
      'dock._session._add_event(dock._session.activity.back()["connection_id"], "a line between")',
      ownConversation,
      settle,
      "var folded: Array = texts.call(dock._chat_view._thread_list)",
      'for button in dock._chat_view._thread_list.find_children("*", "BaseButton", true, false):',
      '\tif button.text.contains("earlier changes"): button.pressed.emit()',
      settle,
      'return {"folded": folded, "unfolded": texts.call(dock._chat_view._thread_list)}',
    ]);
    expect(shown.folded).toContain("file_5.txt");
    expect(shown.folded).toContain("file_3.txt");
    expect(shown.folded).not.toContain("file_2.txt");
    expect(shown.folded.some((text) => /^Show \d+ earlier changes$/.test(text))).toBe(true);
    expect(shown.unfolded).toContain("file_1.txt");
    expect(shown.unfolded).toContain("player.gd");
  });

  test("an open change stays in the chat when the AI goes on changing things", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://reading/first.txt", content: "being read" });
    await runInPanel(editor, [
      'dock._session._add_event(dock._session.activity.back()["connection_id"], "another line between")',
      'dock._session.activity.back()["unix_time"] = Time.get_unix_time_from_system() + 0.001',
      ownConversation,
      settle,
      'press.call(dock._chat_view._thread_list, "first.txt")',
      settle,
    ]);
    for (const number of [1, 2, 3, 4]) {
      await editor.callTool("write_file", { path: `res://reading/later_${number}.txt`, content: "later" });
    }
    const shown = await runInPanel<string[]>(editor, [
      settle,
      "return texts.call(dock._chat_view._thread_list)",
    ]);
    expect(shown).toContain("later_4.txt");
    expect(shown).toContain("first.txt");
    expect(shown.join("\n")).toContain("1 + \nbeing read");
  });

  test("Go back to before this asks first, and then puts the files back", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://undo_me.txt", content: "one" });
    const target = join(editor.projectPath, "undo_me.txt");
    const outcome = await runInPanel<{ question: string; after: string[] }>(editor, [
      ownConversation,
      settle,
      'press.call(dock._chat_view._thread_list, "undo_me.txt")',
      settle,
      'press.call(dock._chat_view._thread_list, "Go back to before this")',
      settle,
      "var question: String = dialog_text.call()",
      "confirm_dialog.call()",
      ...waitForGoingBack,
      settle,
      'return {"question": question, "after": texts.call(dock._chat_view._thread_list)}',
    ]);
    expect(outcome.question).toContain("undo_me.txt");
    expect(await Bun.file(target).exists()).toBe(false);
    expect(outcome.after.join("\n")).toMatch(/You went back to before this at \d\d:\d\d/);
  });
});

describe("messages in the chat", () => {
  test("only the person's message is in a box", async () => {
    if (!editor) return;
    await editor.callTool("reply_to_person", { message: "Done, the player is faster." });
    const boxes = await runInPanel<{ mine: number; ai: number; texts: string[] }>(editor, [
      'var own_id: int = dock._session.activity.back()["connection_id"]',
      "for entry in dock._session.activity: if int(entry.connection_id) > 0: own_id = entry.connection_id",
      'dock._session.send_from_person(own_id, "Make it faster.")',
      "dock.open_chat_with(own_id)",
      settle,
      "var conversation: Array = dock._session.get_conversation(own_id).filter(func(message): return not message.is_event)",
      'var mine: Control = dock._chat_view._build_message_row(conversation.filter(func(message): return message.sender == "You").back())',
      'var ai: Control = dock._chat_view._build_message_row(conversation.filter(func(message): return message.sender != "You").back())',
      'var outcome := {"mine": mine.find_children("*", "PanelContainer", true, false).size(), "ai": ai.find_children("*", "PanelContainer", true, false).size(), "texts": texts.call(dock._chat_view._thread_list)}',
      "mine.free()",
      "ai.free()",
      "return outcome",
    ]);
    expect(boxes.mine).toBe(1);
    expect(boxes.ai).toBe(0);
    expect(boxes.texts).toContain("Done, the player is faster.");
  });

  test("the chat stays where the person reads, and follows when they are at the end", async () => {
    if (!editor) return;
    for (let number = 0; number < 12; number++) {
      await editor.callTool("reply_to_person", { message: `Line one.\n\nLine two of answer ${number}.` });
    }
    const positions = await runInPanel<{ reading: number; at_end: boolean; can_scroll: boolean }>(editor, [
      "var scroll: ScrollContainer = dock._chat_view._thread_scroll",
      "var bar := scroll.get_v_scroll_bar()",
      "var own_id: int = dock._chat_view.get_conversation_id()",
      "dock.open_chat_with(own_id)",
      "for frame in 6: await tree.process_frame",
      "dock.size = Vector2(240, 900)",
      "for frame in 6: await tree.process_frame",
      "var can_scroll: bool = bar.max_value > bar.page + 100",
      "scroll.scroll_vertical = 40",
      'dock._session.post_reply(own_id, "AI", "One more.")',
      "for frame in 6: await tree.process_frame",
      "var reading := scroll.scroll_vertical",
      "scroll.scroll_vertical = int(bar.max_value)",
      'dock._session.post_reply(own_id, "AI", "And one more.")',
      "for frame in 6: await tree.process_frame",
      'return {"reading": reading, "at_end": bar.value + bar.page >= bar.max_value - 2, "can_scroll": can_scroll}',
    ]);
    expect(positions).toEqual({ reading: 40, at_end: true, can_scroll: true });
  });

  test("the send button is an arrow that says what it does", async () => {
    if (!editor) return;
    const button = await runInPanel<{ text: string; has_icon: boolean; tooltip: string }>(editor, [
      "var button: Button = dock._chat_view._composer._send_button",
      'return {"text": button.text, "has_icon": button.icon != null, "tooltip": button.tooltip_text}',
    ]);
    expect(button).toEqual({ text: "", has_icon: true, tooltip: "Send (Enter)" });
  });
});

describe("the Checkpoints tab", () => {
  const openCheckpointsTab = ["dock.open_tab(2)", settle];

  test("the person saves one with a name, and it is in the list", async () => {
    if (!editor) return;
    const shown = await runInPanel<{ list: string[]; field: string }>(editor, [
      ...openCheckpointsTab,
      'dock._checkpoint_list._name_field.text = "Boss fight works"',
      'press.call(dock._checkpoint_list, "Save")',
      settle,
      'return {"list": texts.call(dock._checkpoint_list), "field": dock._checkpoint_list._name_field.text}',
    ]);
    expect(shown.list).toContain("Boss fight works");
    expect(shown.list).toContain("Saved by you");
    expect(shown.field).toBe("");
    // For an AI "you" would be the AI itself.
    const { checkpoints } = await editor.requestEditor<{ checkpoints: { name: string; made_by: string }[] }>(
      "list_checkpoints",
    );
    expect(checkpoints.find((checkpoint) => checkpoint.name === "Boss fight works")?.made_by).toBe(
      "The person",
    );
  });

  test("a name is not needed, and one an AI saves shows up by itself", async () => {
    if (!editor) return;
    await editor.callTool("save_checkpoint", { name: "Before the new level" });
    const shown = await runInPanel<string[]>(editor, [
      ...openCheckpointsTab,
      'press.call(dock._checkpoint_list, "Save")',
      settle,
      "return texts.call(dock._checkpoint_list)",
    ]);
    expect(shown).toContain("My checkpoint");
    expect(shown).toContain("Before the new level");
    expect(shown.some((text) => /^Saved by (?!you)/.test(text))).toBe(true);
  });

  test("a click on one shows what can be done with it; Go back here puts the files back", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://after_boss.txt", content: "later" });
    const outcome = await runInPanel<{ before: string[]; opened: string[]; question: string }>(editor, [
      ...openCheckpointsTab,
      "var before: Array = texts.call(dock._checkpoint_list)",
      'press.call(dock._checkpoint_list, "Boss fight works")',
      settle,
      "var opened: Array = texts.call(dock._checkpoint_list)",
      'press.call(dock._checkpoint_list, "Go back here")',
      settle,
      "var question: String = dialog_text.call()",
      "confirm_dialog.call()",
      ...waitForGoingBack,
      'return {"before": before, "opened": opened, "question": question}',
    ]);
    expect(outcome.before).not.toContain("Go back here");
    expect(outcome.opened).toEqual(expect.arrayContaining(["Go back here", "Rename", "Delete"]));
    expect(outcome.question).toContain("Boss fight works");
    expect(outcome.question).toContain("after_boss.txt");
    expect(await Bun.file(join(editor.projectPath, "after_boss.txt")).exists()).toBe(false);
  });

  test("Rename and Delete work, and Delete asks first", async () => {
    if (!editor) return;
    const outcome = await runInPanel<{ renamed: string[]; question: string; after_delete: string[] }>(
      editor,
      [
        ...openCheckpointsTab,
        'if not texts.call(dock._checkpoint_list).has("Rename"): press.call(dock._checkpoint_list, "Boss fight works")',
        settle,
        'press.call(dock._checkpoint_list, "Rename")',
        settle,
        'dock._checkpoint_list._rename_field.text = "Boss is beaten"',
        'dock._checkpoint_list._rename_field.text_submitted.emit("Boss is beaten")',
        settle,
        "var renamed: Array = texts.call(dock._checkpoint_list)",
        'press.call(dock._checkpoint_list, "Delete")',
        settle,
        "var question: String = dialog_text.call()",
        "confirm_dialog.call()",
        "for frame in 10: await tree.process_frame",
        'return {"renamed": renamed, "question": question, "after_delete": texts.call(dock._checkpoint_list)}',
      ],
    );
    expect(outcome.renamed).toContain("Boss is beaten");
    expect(outcome.renamed).not.toContain("Boss fight works");
    expect(outcome.question).toContain("Boss is beaten");
    expect(outcome.after_delete).not.toContain("Boss is beaten");
    expect(outcome.after_delete).toContain("My checkpoint");
  });
});

describe("the changes in the Checkpoints tab", () => {
  const openCheckpointsTab = ["dock.open_tab(2)", settle];
  const list = "dock._checkpoint_list";

  test("stand in the folder of today, with who made them, and open the old and the new code", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://in_list.txt", content: "one" });
    await editor.callTool("write_file", { path: "res://in_list.txt", content: "two" });
    const shown = await runInPanel<{ closed: string[]; open: string[] }>(editor, [
      ...openCheckpointsTab,
      `var closed: Array = texts.call(${list})`,
      `press.call(${list}, "in_list.txt")`,
      settle,
      `var open: Array = texts.call(${list})`,
      `press.call(${list}, "in_list.txt")`,
      'return {"closed": closed, "open": open}',
    ]);
    expect(shown.closed).toContain("Today");
    expect(shown.closed).toContain("in_list.txt");
    expect(shown.closed.some((text) => /^.+, \d\d:\d\d$/.test(text))).toBe(true);
    // The newest change is on top, so it is the one that opened.
    expect(shown.open.join("\n")).toContain("1 − \none");
    expect(shown.open.join("\n")).toContain("1 + \ntwo");
    expect(shown.open).toContain("Go back to before this");
  });

  test("an older day is a closed folder that still shows the checkpoints with a name", async () => {
    if (!editor) return;
    const shown = await runInPanel<{ closed: string[]; open: string[]; code: string[] }>(editor, [
      "var session = dock._session",
      "var now := Time.get_unix_time_from_system()",
      "var past := now - 3 * 24 * 60 * 60",
      "var day: String = session.format_time(past).left(10)",
      'var lines := [{"kind": "removed", "old_line": 1, "new_line": 0, "text": "old text"}, {"kind": "added", "old_line": 0, "new_line": 1, "text": "new text"}]',
      'var file := {"path": "res://three_days_ago.gd", "change": "changed", "added_lines": 1, "removed_lines": 1, "is_cut": false, "nodes": [], "lines": lines}',
      'session.history.add(day, {"unix_time": past, "client": "Codex", "tool": "edit_script", "title": "Edit script", "status": "done", "result": "", "file_count": 1, "files": [file]}, -1)',
      'var saved: Dictionary = session.save_checkpoint("Level one done", "The person")',
      'session.checkpoints.find_saved(saved["id"])["unix_time"] = past - 60',
      "session.checkpoints._write_index()",
      ...openCheckpointsTab,
      `var closed: Array = texts.call(${list})`,
      "var heading: String = closed.filter(func(text): return text == dock._checkpoint_list.DayText.describe_day(day))[0]",
      `press.call(${list}, heading)`,
      settle,
      `var open: Array = texts.call(${list})`,
      `press.call(${list}, "three_days_ago.gd")`,
      settle,
      `return {"closed": closed, "open": open, "code": texts.call(${list})}`,
    ]);
    expect(shown.closed).toContain("Level one done");
    expect(shown.closed).not.toContain("three_days_ago.gd");
    expect(shown.open).toContain("three_days_ago.gd");
    expect(shown.open.some((text) => /^Codex, \d\d:\d\d$/.test(text))).toBe(true);
    expect(shown.code.join("\n")).toContain("1 − \nold text");
    // Its state is not kept, only its code.
    expect(shown.code).not.toContain("Go back to before this");
  });

  test("Compare shows the files that are different, with their code, and leads back", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://compared.txt", content: "first" });
    await editor.callTool("save_checkpoint", { name: "To compare" });
    await editor.callTool("write_file", { path: "res://compared.txt", content: "second" });
    const shown = await runInPanel<{
      choices: string[];
      difference: string[];
      code: string[];
      back: string[];
    }>(editor, [
      ...openCheckpointsTab,
      `press.call(${list}, "To compare")`,
      settle,
      `press.call(${list}, "Compare")`,
      settle,
      `var menu: PopupMenu = ${list}._compare_menu`,
      "var choices := range(menu.item_count).map(func(index): return menu.get_item_text(index))",
      "menu.hide()",
      "menu.id_pressed.emit(0)",
      settle,
      `var difference: Array = texts.call(${list})`,
      `press.call(${list}, "compared.txt")`,
      settle,
      `var code: Array = texts.call(${list})`,
      `press.call(${list}, "Back to the list")`,
      settle,
      `return {"choices": choices, "difference": difference, "code": code, "back": texts.call(${list})}`,
    ]);
    expect(shown.choices.slice(0, 2)).toEqual(["Compare with", "The project now"]);
    expect(shown.choices.some((text) => /^Level one done, \d+ \w+ \d\d:\d\d$/.test(text))).toBe(true);
    expect(shown.difference[1]).toMatch(/^From "To compare" \(\d\d:\d\d\) to the project now$/);
    expect(shown.difference[2]).toStartWith("1 file is different.");
    expect(shown.code.join("\n")).toContain("1 − \nfirst");
    expect(shown.code.join("\n")).toContain("1 + \nsecond");
    expect(shown.back).toContain("To compare");
    expect(shown.back).not.toContain("Back to the list");
  });
});

describe("the Checkpoints tab while an AI works", () => {
  const list = "dock._checkpoint_list";

  test("an open change stays open", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://stays_open.txt", content: "still here" });
    await runInPanel(editor, [
      "dock.open_tab(2)",
      settle,
      `press.call(${list}, "stays_open.txt")`,
      settle,
      "return null",
    ]);
    await editor.callTool("write_file", { path: "res://written_meanwhile.txt", content: "new" });
    const shown = await runInPanel<string[]>(editor, [settle, `return texts.call(${list})`]);
    expect(shown).toContain("written_meanwhile.txt");
    expect(shown.join("\n")).toContain("still here");
  });

  test("a name being typed is not lost", async () => {
    if (!editor) return;
    await editor.callTool("save_checkpoint", { name: "To rename" });
    await runInPanel(editor, [
      "dock.open_tab(2)",
      settle,
      `press.call(${list}, "To rename")`,
      settle,
      `press.call(${list}, "Rename")`,
      settle,
      `${list}._rename_field.text = "Half a na"`,
      "return null",
    ]);
    await editor.callTool("write_file", { path: "res://written_while_renaming.txt", content: "new" });
    const typed = await runInPanel<string>(editor, [settle, `return ${list}._rename_field.text`]);
    expect(typed).toBe("Half a na");
    const shown = await runInPanel<string[]>(editor, [
      `${list}._rename_field.text_submitted.emit("A new name")`,
      settle,
      `return texts.call(${list})`,
    ]);
    expect(shown).toContain("A new name");
    expect(shown).toContain("written_while_renaming.txt");
  });

  test("two checkpoints are compared from the older to the newer one", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://between.txt", content: "older text" });
    await editor.callTool("save_checkpoint", { name: "First of two" });
    await editor.callTool("write_file", {
      path: "res://between.txt",
      content: "newer text",
    });
    await editor.callTool("save_checkpoint", { name: "Second of two" });
    const shown = await runInPanel<string[]>(editor, [
      "dock.open_tab(2)",
      settle,
      `press.call(${list}, "Second of two")`,
      settle,
      `press.call(${list}, "Compare")`,
      settle,
      `var menu: PopupMenu = ${list}._compare_menu`,
      "var other_id := -1",
      'for index in menu.item_count: if menu.get_item_text(index).begins_with("First of two"): other_id = menu.get_item_id(index)',
      "menu.hide()",
      "menu.id_pressed.emit(other_id)",
      settle,
      `press.call(${list}, "between.txt")`,
      settle,
      `var shown: Array = texts.call(${list})`,
      `press.call(${list}, "Back to the list")`,
      settle,
      "return shown",
    ]);
    expect(shown[1]).toMatch(/^From "First of two" \(.+\) to "Second of two" \(.+\)$/);
    expect(shown.join("\n")).toContain("1 − \nolder text");
    expect(shown.join("\n")).toContain("1 + \nnewer text");
  });
});

describe("the look of the panel", () => {
  test("every tab fits the narrowest dock, also with unread answers", async () => {
    if (!editor) return;
    const widths = await runInPanel<{ widths: number[]; limit: number; title: string }>(editor, [
      "var ids: Array = dock._session.get_app_connection_ids()",
      "dock.open_tab(2)",
      'for number in 12: dock._session.post_reply(ids[0], "AI", "Unread.")',
      settle,
      "var widths := []",
      "var title: String = dock._tab_buttons[0].text",
      "for tab in 3:",
      "\tdock.open_tab(tab)",
      "\tdock._tab_buttons[0].text = title",
      "\tfor frame in 4: await tree.process_frame",
      "\twidths.append(dock.get_combined_minimum_size().x)",
      'return {"widths": widths, "limit": 240 * EditorInterface.get_editor_scale(), "title": title}',
    ]);
    expect(widths.title).toBe("My apps •");
    expect(widths.widths).toEqual([widths.limit, widths.limit, widths.limit]);
  });

  test("a long app name does not make the dock wider", async () => {
    if (!editor) return;
    const shown = await runInPanel<{ width: number; limit: number }>(editor, [
      "var own_id: int = dock._session.get_app_connection_ids()[0]",
      'var old_name: String = dock._session.connections[own_id]["name"]',
      'dock._session.connections[own_id]["name"] = "The app that builds all of the levels for me"',
      "dock._session.listening[own_id] = true",
      "dock.open_chat_with(own_id)",
      "dock._session.connections_changed.emit()",
      settle,
      "for frame in 4: await tree.process_frame",
      "var width: float = dock.get_combined_minimum_size().x",
      'dock._session.connections[own_id]["name"] = old_name',
      "dock._session.listening.erase(own_id)",
      "dock._session.connections_changed.emit()",
      settle,
      'return {"width": width, "limit": 240 * EditorInterface.get_editor_scale()}',
    ]);
    expect(shown.width).toBe(shown.limit);
  });

  test("a message nobody reads says why, and what to do", async () => {
    if (!editor) return;
    const shown = await runInPanel<{ waiting: string[]; listening: string[]; mode: boolean }>(editor, [
      "var own_id: int = dock._session.get_app_connection_ids()[0]",
      "dock.open_chat_with(own_id)",
      'dock._session.send_from_person(own_id, "Are you there?")',
      settle,
      "var waiting: Array = texts.call(dock._chat_view)",
      "dock._session.listening[own_id] = true",
      "dock._session.listening_changed.emit()",
      settle,
      "var listening: Array = texts.call(dock._chat_view) + texts.call(dock._app_picker)",
      "dock._session.listening.erase(own_id)",
      "dock._session.listening_changed.emit()",
      'return {"waiting": waiting, "listening": listening, "mode": dock._chat_view._composer.is_ancestor_of(dock._chat_view._mode_button)}',
    ]);
    expect(shown.waiting).toContain("Not read yet");
    expect(shown.waiting).toContain("Copy what to tell it");
    expect(shown.waiting.some((text) => text.includes("reads this the next time it uses Godot"))).toBe(true);
    expect(shown.listening).not.toContain("Copy what to tell it");
    expect(shown.listening).toContain("Listening");
    expect(shown.mode).toBe(true);
  });
});

describe("Wingman AI", () => {
  test("shows the old and new code of its own steps too", async () => {
    if (!editor) return;
    const shown = await runInPanel<{ linked: boolean; closed: string[]; open: string[]; saved: string }>(
      editor,
      [
        "var session = dock._session",
        "var ai = dock._wingman_ai",
        'session.add_connection(902, {"ai_client": "wingman-ai"})',
        'var input := {"path": "res://by_wingman.txt", "content": "hello"}',
        'ai._on_event("", {"kind": "tool_call", "callId": "call-1", "toolName": "godot_wingman_write_file", "status": "started", "input": input})',
        'var decision: Dictionary = await session.authorize({"tool": "write_file", "title": "Write file", "input": input, "_caller": {"connection_id": 902}})',
        'var file := FileAccess.open("res" + "://by_wingman.txt", FileAccess.WRITE)',
        'file.store_string("hello")',
        "file.close()",
        'session.finish(decision.activity_id, true, "")',
        'ai._on_event("", {"kind": "tool_call", "callId": "call-1", "toolName": "godot_wingman_write_file", "status": "completed", "input": input})',
        "ai.is_started = true",
        'ai.program_override = {"command": "none", "arguments": PackedStringArray(), "version": "9.9.9"}',
        'ai.engine = {"installed": true}',
        "dock.open_tab(1)",
        "dock._wingman_page._refresh()",
        settle,
        "var list: Node = dock._wingman_page._thread_list",
        "var closed: Array = texts.call(list)",
        'press.call(list, "by_wingman.txt")',
        settle,
        "var open: Array = texts.call(list)",
        "ai._save()",
        "var saved := FileAccess.get_file_as_string(ai.DATA_PATH)",
        'var linked: bool = ai.items.back().get("activity_id", -1) == decision.activity_id',
        "ai.new_chat()",
        "ai.program_override = {}",
        "ai.is_started = false",
        "session.remove_connection(902)",
        'return {"linked": linked, "closed": closed, "open": open, "saved": saved}',
      ],
    );
    expect(shown.linked).toBe(true);
    expect(shown.closed).toContain("by_wingman.txt");
    expect(shown.closed).toContain("new");
    expect(shown.open.join("\n")).toContain("1 + \nhello");
    // Steps are numbered from 1 in every editor session, so the number must not be kept.
    expect(shown.saved).toContain("write_file");
    expect(shown.saved).not.toContain("activity_id");
  });

  test("an open step stays open and in place while the answer goes on", async () => {
    if (!editor) return;
    const outcome = await runInPanel<{
      follows: boolean;
      can_scroll: boolean;
      reading: number;
      open: string[];
      after_sending: boolean;
      streaming_time: number;
    }>(editor, [
      "var session = dock._session",
      "var ai = dock._wingman_ai",
      'session.add_connection(903, {"ai_client": "wingman-ai"})',
      "ai.is_started = true",
      'ai.program_override = {"command": "none", "arguments": PackedStringArray(), "version": "9.9.9"}',
      'ai.engine = {"installed": true}',
      "dock.open_tab(1)",
      "dock._wingman_page._refresh()",
      "dock.size = Vector2(240, 900)",
      'var input := {"path": "res://second_by_wingman.txt", "content": "hello"}',
      'ai._on_event("", {"kind": "tool_call", "callId": "call-2", "toolName": "godot_wingman_write_file", "status": "started", "input": input})',
      'var decision: Dictionary = await session.authorize({"tool": "write_file", "title": "Write file", "input": input, "_caller": {"connection_id": 903}})',
      'var file := FileAccess.open("res" + "://second_by_wingman.txt", FileAccess.WRITE)',
      'file.store_string("hello")',
      "file.close()",
      'session.finish(decision.activity_id, true, "")',
      'var completed := {"kind": "tool_call", "callId": "call-2", "toolName": "godot_wingman_write_file", "status": "completed", "input": input}',
      'ai._on_event("", completed)',
      settle,
      "var list: Control = dock._wingman_page._thread_list",
      "var scroll: ScrollContainer = dock._wingman_page._thread_scroll",
      "var bar := scroll.get_v_scroll_bar()",
      'press.call(list, "second_by_wingman.txt")',
      // Long wrapped text in many pieces: the view follows it.
      "var started_at := Time.get_ticks_msec()",
      "for piece in 40:",
      '\tai._on_event("", {"kind": "text", "partId": "part-1", "text": "Some more words of a long answer that wraps in a narrow panel. "})',
      "\tawait tree.process_frame",
      settle,
      "var streaming_time := Time.get_ticks_msec() - started_at",
      "var follows: bool = bar.value + bar.page >= bar.max_value - 2",
      "var can_scroll: bool = bar.max_value > bar.page + 100",
      "scroll.scroll_vertical = 20",
      "for piece in 5:",
      '\tai._on_event("", {"kind": "text", "partId": "part-1", "text": "And more. "})',
      "\tawait tree.process_frame",
      // The same event twice must not lose the change.
      'ai._on_event("", completed)',
      'ai._on_event("", {"kind": "text", "partId": "part-2", "text": "A new part."})',
      settle,
      "var reading := scroll.scroll_vertical",
      "var open: Array = texts.call(list)",
      'ai._add_item({"type": "person", "text": "Next question"})',
      settle,
      "var after_sending: bool = bar.value + bar.page >= bar.max_value - 2",
      "ai.new_chat()",
      "ai.program_override = {}",
      "ai.is_started = false",
      "session.remove_connection(903)",
      'return {"follows": follows, "can_scroll": can_scroll, "reading": reading, "open": open, "after_sending": after_sending, "streaming_time": streaming_time}',
    ]);
    expect(outcome.open).toContain("second_by_wingman.txt");
    expect(outcome.open.join("\n")).toContain("1 + \nhello");
    expect(outcome.follows).toBe(true);
    expect(outcome.can_scroll).toBe(true);
    expect(outcome.reading).toBe(20);
    expect(outcome.after_sending).toBe(true);
    // About 12 seconds when every new text is first laid out without a width, 1 second otherwise.
    expect(outcome.streaming_time).toBeLessThan(5000);
  });

  test("the panel caused no errors", async () => {
    if (!editor) return;
    const logs = await editor.callTool("get_logs", { levels: ["error", "script_error"] });
    expect(logs.text).not.toContain("addons/godot_wingman");
  });
});
