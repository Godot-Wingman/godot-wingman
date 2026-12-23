/**
 * Checkpoints as in a game: saved by hand or by themselves, kept after a restart, and
 * holding what is open in the editor too, also when it was not saved to disk.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync } from "node:fs";
import { cp } from "node:fs/promises";
import { join } from "node:path";
import { parseJson, startTestEditor, type TestEditor, type ToolCallOutcome } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

const SCENE_UID = "uid://c4wingman0001";
const SECOND_SCENE = '[gd_scene format=3]\n\n[node name="Second" type="Node2D"]\n';
const CHECKPOINT_STORE = "res://addons/godot_wingman/session/checkpoint_store.gd";
const SCENE_SNAPSHOTS = "res://addons/godot_wingman/session/open_scene_snapshots.gd";
const TIMER_VARIABLE = "GODOT_WINGMAN_AUTO_CHECKPOINT_SECONDS";

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor({
    initialToolsets: ["core", "scene", "filesystem"],
    confirmationTimeoutSeconds: 20,
    prepareProject: async (projectPath) => {
      const mainScene = join(projectPath, "main.tscn");
      const text = await Bun.file(mainScene).text();
      await Bun.write(mainScene, text.replace("format=3]", `format=3 uid="${SCENE_UID}"]`));
      await Bun.write(join(projectPath, "second.tscn"), SECOND_SCENE);
      await Bun.write(join(projectPath, "notes.txt"), "first");
    },
  });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

interface Checkpoint {
  id: number;
  kind: "auto" | "manual";
  name: string;
  made_by: string;
  changed_files: string[];
}

async function runInEditor<Result>(testEditor: TestEditor, code: string): Promise<Result> {
  return (await testEditor.requestEditor<{ result: Result }>("execute_script", { code })).result;
}

async function listCheckpoints(testEditor: TestEditor): Promise<Checkpoint[]> {
  return parseJson<{ checkpoints: Checkpoint[] }>(await testEditor.callTool("list_checkpoints")).checkpoints;
}

async function save(testEditor: TestEditor, name: string): Promise<number> {
  const outcome = await testEditor.callTool("save_checkpoint", { name });
  expect(outcome.isError).toBe(false);
  return parseJson<{ id: number }>(outcome).id;
}

async function answerQuestion(testEditor: TestEditor, answer: string): Promise<void> {
  await runInEditor(
    testEditor,
    `load("res://addons/godot_wingman/ui/confirmation_prompt.gd").answer_open_dialog("${answer}")\nreturn null`,
  );
}

/** Goes back like an AI does, and answers the question the person gets. */
async function goBack(testEditor: TestEditor, id: number, answer = "allow"): Promise<ToolCallOutcome> {
  let isFinished = false;
  const goingBack = testEditor.callTool("go_back_to_checkpoint", { checkpoint_id: id }).finally(() => {
    isFinished = true;
  });
  while (!isFinished) {
    await runInEditor(
      testEditor,
      `load("res://addons/godot_wingman/ui/confirmation_prompt.gd").answer_open_dialog("${answer}")\nreturn null`,
    );
    await Bun.sleep(100);
  }
  return goingBack;
}

function nodeNames(testEditor: TestEditor): Promise<string[]> {
  return runInEditor(
    testEditor,
    "return EditorInterface.get_edited_scene_root().get_children().map(func(node): return String(node.name))",
  );
}

async function lastStep(testEditor: TestEditor): Promise<number> {
  const state = await testEditor.requestEditor<{ activity: { id: number }[] }>("get_session_state");
  return state.activity.at(-1)?.id ?? -1;
}

function projectFile(testEditor: TestEditor, name: string) {
  return Bun.file(join(testEditor.projectPath, name));
}

// Godot 4.5 and 4.6 cannot say which scenes are unsaved; the addon then compares them itself.
describe.each([
  ["asking the editor", true],
  ["without asking the editor", false],
])("going back with unsaved scenes, %s", (_name, canAskEditor) => {
  beforeAll(async () => {
    if (!editor) return;
    await editor.callTool("save_scene");
    if (canAskEditor) return;
    await runInEditor(editor, `load("${SCENE_SNAPSHOTS}")._can_ask_editor = false\nreturn null`);
  });

  afterAll(async () => {
    if (!editor) return;
    await runInEditor(
      editor,
      `load("${SCENE_SNAPSHOTS}")._can_ask_editor = EditorInterface.has_method("get_unsaved_scenes")\nreturn null`,
    );
  });

  test("takes back a node that was never saved to disk, and keeps the one before it", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Node2D", name: "First" });
    await editor.callTool("add_node", { type: "Node2D", name: "Later" });
    await editor.requestEditor("go_back_to_before_step", { activity_id: await lastStep(editor) });
    const names = await nodeNames(editor);
    expect(names).toContain("First");
    expect(names).not.toContain("Later");
    expect(await projectFile(editor, "main.tscn").text()).toContain(`uid="${SCENE_UID}"`);
  });

  test("does not call an unsaved scene changed when nothing happened to it", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Sprite2D", name: "Untouched" });
    await editor.callTool("write_file", { path: "res://between.txt", content: "a step" });
    const outcome = await editor.requestEditor<{ changed: string[]; removed: string[] }>(
      "go_back_to_before_step",
      { activity_id: await lastStep(editor) },
    );
    expect(outcome.changed).toEqual([]);
    expect(outcome.removed).toEqual(["res://between.txt"]);
    expect(await nodeNames(editor)).toContain("Untouched");
  });

  test("takes back a new order of the nodes", async () => {
    if (!editor) return;
    await editor.callTool("save_scene");
    const before = await nodeNames(editor);
    await editor.callTool("move_node", { node_path: before[0], new_parent_path: ".", index: 1 });
    expect(await nodeNames(editor)).not.toEqual(before);
    const step = await lastStep(editor);
    // The next step sees the new order as the state to go back to.
    await editor.callTool("write_file", { path: "res://order.txt", content: "a step" });
    const moved = await nodeNames(editor);
    await editor.requestEditor("go_back_to_before_step", { activity_id: step });
    expect(await nodeNames(editor)).toEqual(before);
    const [safety] = await listCheckpoints(editor);
    await goBack(editor, safety?.id ?? -1);
    expect(await nodeNames(editor)).toEqual(moved);
  });

  test("works for a scene open in another tab", async () => {
    if (!editor) return;
    await editor.callTool("open_scene", { path: "res://second.tscn" });
    await editor.callTool("add_node", { type: "Node2D", name: "InSecond" });
    const step = await lastStep(editor);
    await editor.callTool("open_scene", { path: "res://main.tscn" });
    await editor.requestEditor("go_back_to_before_step", { activity_id: step });
    await editor.callTool("open_scene", { path: "res://second.tscn" });
    expect(await nodeNames(editor)).toEqual([]);
    await editor.callTool("open_scene", { path: "res://main.tscn" });
  });
});

describe("saved checkpoints", () => {
  test("bring back files and unsaved scenes, and going back can itself be undone", async () => {
    if (!editor) return;
    await Bun.write(join(editor.projectPath, "notes.txt"), "works");
    await editor.callTool("add_node", { type: "Node2D", name: "Boss" });
    const saved = await save(editor, "Boss fight works");
    await editor.callTool("delete_nodes", { node_paths: ["Boss"] });
    await Bun.write(join(editor.projectPath, "notes.txt"), "broken");

    const outcome = await goBack(editor, saved);
    expect(outcome.isError).toBe(false);
    expect(await nodeNames(editor)).toContain("Boss");
    expect(await projectFile(editor, "notes.txt").text()).toBe("works");

    const [safety] = await listCheckpoints(editor);
    expect(safety?.kind).toBe("auto");
    expect(safety?.name).toContain("Before going back");
    await goBack(editor, safety?.id ?? -1);
    expect(await nodeNames(editor)).not.toContain("Boss");
    expect(await projectFile(editor, "notes.txt").text()).toBe("broken");
  });

  test("ask the person before going back, even with full access, and say to what", async () => {
    if (!editor) return;
    const saved = await save(editor, "Before the question");
    await Bun.write(join(editor.projectPath, "notes.txt"), "newer");
    const goingBack = editor.callTool("go_back_to_checkpoint", { checkpoint_id: saved });
    let question = "";
    while (question === "") {
      await Bun.sleep(100);
      question = await runInEditor<string>(
        editor,
        'var texts := ""\nfor box in EditorInterface.get_base_control().find_children("*", "TextEdit", true, false):\n\tif box.text.contains("files put back"):\n\t\ttexts += box.text\nreturn texts',
      );
    }
    expect(question).toContain("Before the question");
    expect(question).toContain("res://notes.txt");
    await runInEditor(
      editor,
      'load("res://addons/godot_wingman/ui/confirmation_prompt.gd").answer_open_dialog("deny")\nreturn null',
    );
    const outcome = await goingBack;
    expect(outcome.isError).toBe(true);
    expect(await projectFile(editor, "notes.txt").text()).toBe("newer");
  });

  test("say who made them and which files changed since the one before", async () => {
    if (!editor) return;
    await save(editor, "Base");
    await Bun.write(join(editor.projectPath, "notes.txt"), "listed change");
    await save(editor, "With a change");
    const [newest] = await listCheckpoints(editor);
    expect(newest).toMatchObject({
      kind: "manual",
      name: "With a change",
      changed_files: ["res://notes.txt"],
    });
    expect(newest?.made_by).not.toBe("");
  });

  test("a wrong id is an error that says what to do", async () => {
    if (!editor) return;
    const outcome = await goBack(editor, 987654);
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("list_checkpoints");
  });

  test("are still there after the editor restarts, and can still bring files back", async () => {
    if (!editor) return;
    await Bun.write(join(editor.projectPath, "notes.txt"), "before the restart");
    const saved = await save(editor, "Kept");
    await Bun.write(join(editor.projectPath, "notes.txt"), "after the restart");
    // A new store reads everything from disk, like the editor does when it starts.
    const restored = await runInEditor<{ names: string[]; changed: string[]; failed: string[] }>(
      editor,
      [
        `var store = load("${CHECKPOINT_STORE}").new("res://.wingman/checkpoints", "res://addons/godot_wingman")`,
        'var names = store.list_saved().map(func(saved): return saved["name"])',
        `var outcome = store.restore(${saved})`,
        'return {"names": names, "changed": outcome["changed"], "failed": outcome["failed"]}',
      ].join("\n"),
    );
    expect(restored.names).toContain("Kept");
    expect(restored.changed).toEqual(["res://notes.txt"]);
    expect(restored.failed).toEqual([]);
    expect(await projectFile(editor, "notes.txt").text()).toBe("before the restart");
  });

  test("the ones made by themselves are limited to ten, yours stay", async () => {
    if (!editor) return;
    await save(editor, "Mine");
    for (let round = 0; round < 12; round++) {
      await Bun.write(join(editor.projectPath, "notes.txt"), `round ${round}`);
      await editor.requestEditor("auto_save_checkpoint");
    }
    const checkpoints = await listCheckpoints(editor);
    expect(checkpoints.filter((checkpoint) => checkpoint.kind === "auto")).toHaveLength(10);
    expect(checkpoints.map((checkpoint) => checkpoint.name)).toContain("Mine");
  });

  test("the oldest one can still be gone back to when a new one is due", async () => {
    if (!editor) return;
    const oldest = (await listCheckpoints(editor)).filter((checkpoint) => checkpoint.kind === "auto").at(-1);
    // All of them are more than ten minutes old, so the next change saves a new one first.
    const indexFile = join(editor.projectPath, ".wingman", "checkpoints", "index.json");
    const index = await Bun.file(indexFile).json();
    for (const checkpoint of index.checkpoints) checkpoint.unix_time -= 3600;
    await Bun.write(indexFile, JSON.stringify(index));
    await Bun.write(join(editor.projectPath, "notes.txt"), "newest work");
    const goingBack = editor.callTool("go_back_to_checkpoint", { checkpoint_id: oldest?.id });
    await Bun.sleep(500);
    // The timer saves too while the person reads the question.
    await editor.requestEditor("auto_save_checkpoint");
    await answerQuestion(editor, "allow");
    const outcome = await goingBack;
    expect(outcome.isError).toBe(false);
    expect(await projectFile(editor, "notes.txt").text()).toBe("round 2");
  });

  test("nothing is saved by itself while nothing changes", async () => {
    if (!editor) return;
    await editor.requestEditor("auto_save_checkpoint");
    const before = await listCheckpoints(editor);
    const outcome = await editor.requestEditor<{ saved: boolean }>("auto_save_checkpoint");
    expect(outcome.saved).toBe(false);
    expect(await listCheckpoints(editor)).toEqual(before);
  });

  test("deleting one keeps the others whole", async () => {
    if (!editor) return;
    await Bun.write(join(editor.projectPath, "notes.txt"), "stays");
    const kept = await save(editor, "Stays");
    await Bun.write(join(editor.projectPath, "notes.txt"), "goes away");
    const deleted = await save(editor, "Goes away");
    await editor.requestEditor("rename_checkpoint", { checkpoint_id: kept, name: "Renamed" });
    await editor.requestEditor("delete_checkpoint", { checkpoint_id: deleted });
    const names = (await listCheckpoints(editor)).map((checkpoint) => checkpoint.name);
    expect(names).toContain("Renamed");
    expect(names).not.toContain("Goes away");
    await goBack(editor, kept);
    expect(await projectFile(editor, "notes.txt").text()).toBe("stays");
  });

  test("deleted ones free their space, steps are gone when the editor closes", async () => {
    if (!editor) return;
    const counts = await runInEditor<number[]>(
      editor,
      [
        `var store = load("${CHECKPOINT_STORE}").new("res://.wingman/space_test", "res://addons/godot_wingman")`,
        'var write := func(text):\n\tvar file := FileAccess.open("res://notes.txt", FileAccess.WRITE)\n\tfile.store_string(text)\n\tfile.close()',
        'var count := func(): return DirAccess.get_files_at("res://.wingman/space_test").size()',
        'store.save("manual", "One", "test")',
        "var counts := [count.call()]",
        'write.call("space two")',
        'var second = store.save("manual", "Two", "test")',
        "counts.append(count.call())",
        "store.delete_saved(second)",
        "counts.append(count.call())",
        'write.call("space three")',
        "store.take()",
        "counts.append(count.call())",
        "store.close()",
        "counts.append(count.call())",
        "return counts",
      ].join("\n"),
    );
    const [first = 0, withSecond, afterDelete, withStep, afterClose] = counts;
    expect([withSecond, afterDelete, withStep, afterClose]).toEqual([first + 3, first, first + 3, first]);
  });

  test("two editors with the same project see each other's checkpoints", async () => {
    if (!editor) return;
    const names = await runInEditor<string[][]>(
      editor,
      [
        `var script = load("${CHECKPOINT_STORE}")`,
        'var first = script.new("res://.wingman/shared_test", "res://addons/godot_wingman")',
        "OS.delay_msec(5)",
        'var second = script.new("res://.wingman/shared_test", "res://addons/godot_wingman")',
        'var names := func(store): return store.list_saved().map(func(saved): return "%d %s" % [saved["id"], saved["name"]])',
        'first.save("manual", "By the first", "test")',
        'var by_second = second.save("manual", "By the second", "test")',
        "var both = names.call(first)",
        "first.delete_saved(by_second)",
        'second.save("manual", "Later", "test")',
        "return [both, names.call(first)]",
      ].join("\n"),
    );
    expect(names[0]).toEqual(["2 By the second", "1 By the first"]);
    expect(names[1]?.map((name) => name.slice(2))).toEqual(["Later", "By the first"]);
  });

  test("a damaged list of checkpoints is put aside, and saving works again", async () => {
    if (!editor) return;
    const outcome = await runInEditor<{ before: number; saved: number; after: number; kept: string }>(
      editor,
      [
        `var script = load("${CHECKPOINT_STORE}")`,
        'var folder := "res://.wingman/damaged_test"',
        'script.new(folder, "res://addons/godot_wingman").save("manual", "Lost", "test")',
        'var file := FileAccess.open(folder + "/index.json", FileAccess.WRITE)',
        'file.store_string("{ half")',
        "file.close()",
        "OS.delay_msec(5)",
        'var store = script.new(folder, "res://addons/godot_wingman")',
        "var before: int = store.list_saved().size()",
        'var saved: int = store.save("manual", "New", "test")',
        'return {"before": before, "saved": saved, "after": store.list_saved().size(), "kept": FileAccess.get_file_as_string(folder + "/index.json.unreadable")}',
      ].join("\n"),
    );
    expect(outcome).toMatchObject({ before: 0, after: 1, kept: "{ half" });
    expect(outcome.saved).toBeGreaterThan(0);
  });

  test("say when a scene was never saved to a file, because it is not in the checkpoint", async () => {
    if (!editor) return;
    // Only Godot 4.6 and newer can make such a scene from code.
    if (!(await runInEditor<boolean>(editor, 'return EditorInterface.has_method("add_root_node")'))) return;
    await runInEditor(
      editor,
      'EditorInterface.close_scene()\nwhile EditorInterface.get_edited_scene_root() != null:\n\tEditorInterface.close_scene()\nvar root := Node2D.new()\nroot.name = "NeverSaved"\nEditorInterface.call("add_root_node", root)\nreturn null',
    );
    const outcome = await editor.callTool("save_checkpoint", { name: "With a new scene" });
    expect(parseJson<{ notes: string[] }>(outcome).notes[0]).toContain("NeverSaved");
  });

  test("live in their own folder that git ignores and the file tools leave alone", async () => {
    if (!editor) return;
    expect(await projectFile(editor, ".wingman/.gitignore").text()).toContain("*");
    expect(existsSync(join(editor.projectPath, ".godot", "godot_wingman", "checkpoints"))).toBe(false);
    const outcome = await editor.callTool("write_file", {
      path: "res://.wingman/checkpoints/index.json",
      content: "{}",
    });
    expect(outcome.isError).toBe(true);
  });
});

describe("after a restart", () => {
  test("a new editor has the old checkpoints and saves by itself while something changes", async () => {
    if (!editor) return;
    await Bun.write(join(editor.projectPath, "notes.txt"), "from the first editor");
    const saved = await save(editor, "From the first editor");
    const oldCheckpoints = join(editor.projectPath, ".wingman");
    process.env[TIMER_VARIABLE] = "1";
    let secondEditor: TestEditor | null = null;
    try {
      secondEditor = await startTestEditor({
        initialToolsets: ["core", "scene"],
        prepareProject: (projectPath) =>
          cp(oldCheckpoints, join(projectPath, ".wingman"), { recursive: true }),
      });
      if (!secondEditor) return;
      await Bun.write(join(secondEditor.projectPath, "notes.txt"), "from the second editor");
      let newest: Checkpoint | undefined;
      for (let attempt = 0; attempt < 60 && newest?.kind !== "auto"; attempt++) {
        await Bun.sleep(100);
        newest = (await listCheckpoints(secondEditor))[0];
      }
      expect(newest).toMatchObject({
        kind: "auto",
        made_by: "Godot Wingman",
        changed_files: expect.arrayContaining(["res://notes.txt"]),
      });
      expect((await listCheckpoints(secondEditor)).map((checkpoint) => checkpoint.name)).toContain(
        "From the first editor",
      );
      await goBack(secondEditor, saved);
      expect(await projectFile(secondEditor, "notes.txt").text()).toBe("from the first editor");
    } finally {
      delete process.env[TIMER_VARIABLE];
      await secondEditor?.stop();
    }
  });
});
