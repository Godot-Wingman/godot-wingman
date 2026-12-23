/**
 * What is kept about changes: a checkpoint before every run of the game, the changes of the AIs
 * by date (also after a restart), and the difference between two checkpoints.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

const BRIDGE_AUTOLOAD = "GodotWingmanGameBridge";
let editor: TestEditor | null = null;

/** What an earlier editor session left behind: a change, a broken line, and a day too long ago. */
const pastRecord = {
  unix_time: 1_765_000_000,
  client: "Claude Code",
  tool: "edit_script",
  title: "Edit script: res://old.gd",
  status: "done",
  result: "",
  file_count: 1,
  files: [
    {
      path: "res://old.gd",
      change: "changed",
      added_lines: 1,
      removed_lines: 1,
      is_cut: false,
      nodes: [],
      lines: [
        { kind: "removed", old_line: 4, new_line: 0, text: "const SPEED := 1.0" },
        { kind: "added", old_line: 0, new_line: 4, text: "const SPEED := 2.0" },
      ],
    },
  ],
};
const recentDay = new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString().slice(0, 10);
const longAgo = "2020-01-01";

beforeAll(async () => {
  editor = await startTestEditor({
    initialToolsets: ["core", "scene", "script", "filesystem", "play"],
    prepareProject: async (projectPath) => {
      const folder = join(projectPath, ".wingman", "changes");
      await mkdir(folder, { recursive: true });
      await Bun.write(join(folder, `${recentDay}.jsonl`), `${JSON.stringify(pastRecord)}\n{"broken\n`);
      await Bun.write(join(folder, `${longAgo}.jsonl`), `${JSON.stringify(pastRecord)}\n`);
    },
  });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

/** Runs GDScript with `session`, the addon's own session. */
async function runWithSession<Result>(testEditor: TestEditor, lines: string[]): Promise<Result> {
  const code = [
    "var session: RefCounted = null",
    'for plugin in editor.get_base_control().get_tree().root.find_children("*", "EditorPlugin", true, false):',
    '\tif plugin.get_script() != null and plugin.get_script().resource_path == "res://addons/godot_wingman/plugin.gd":',
    "\t\tsession = plugin._session",
    ...lines,
  ].join("\n");
  return (await testEditor.requestEditor<{ result: Result }>("execute_script", { code })).result;
}

interface Checkpoint {
  id: number;
  kind: string;
  name: string;
}

async function listCheckpoints(testEditor: TestEditor): Promise<Checkpoint[]> {
  return parseJson<{ checkpoints: Checkpoint[] }>(await testEditor.callTool("list_checkpoints")).checkpoints;
}

describe("the changes by date", () => {
  test("are kept from earlier sessions; a broken line does not hide the others", async () => {
    if (!editor) return;
    const kept = await runWithSession<{ days: string[]; titles: string[]; line: unknown }>(editor, [
      `var records: Array = session.history.read_day("${recentDay}")`,
      'return {"days": session.history.list_days(), "titles": records.map(func(record): return record["title"]), "line": str(records[0]["files"][0]["lines"][0]["old_line"])}',
    ]);
    expect(kept.days).toContain(recentDay);
    expect(kept.titles).toEqual(["Edit script: res://old.gd"]);
    // JSON has no whole numbers for Godot: a line number must not be shown as "4.0".
    expect(kept.line).toBe("4");
  });

  test("older ones than a month are deleted", () => {
    if (!editor) return;
    expect(existsSync(join(editor.projectPath, ".wingman", "changes", `${longAgo}.jsonl`))).toBe(false);
  });

  test("a change is written with its old and new code", async () => {
    if (!editor) return;
    await editor.callTool("edit_script", { path: "res://player.gd", old_text: "200.0", new_text: "250.0" });
    const folder = join(editor.projectPath, ".wingman", "changes");
    await Bun.sleep(200);
    const today = readdirSync(folder).sort().at(-1) ?? "";
    const lines = (await Bun.file(join(folder, today)).text()).trim().split("\n");
    const record = JSON.parse(lines.at(-1) ?? "{}");
    expect(record).toMatchObject({ tool: "edit_script", status: "done", file_count: 1 });
    expect(record.files[0]).toMatchObject({ path: "res://player.gd", added_lines: 1, removed_lines: 1 });
    expect(JSON.stringify(record.files[0].lines)).toContain("250.0");
    // Numbers of steps and connections start again in every session.
    expect(record).not.toHaveProperty("activity_id");
  });

  test("a step that only looked like a change is not in the list, a refused one is", async () => {
    if (!editor) return;
    await editor.callTool("save_scene");
    const count = "return session.history.read_day(session.history.list_days()[0]).size()";
    const before = await runWithSession<number>(editor, [count]);
    await editor.callTool("save_scene");
    expect(await runWithSession<number>(editor, [count])).toBe(before);
    await editor.requestEditor("set_editor_permission_mode", { mode: "read-only" });
    await editor.callTool("write_file", { path: "res://blocked.txt", content: "no" });
    await editor.requestEditor("set_editor_permission_mode", { mode: "full" });
    expect(await runWithSession<number>(editor, [count])).toBe(before + 1);
  });
});

describe("a binary scene (.scn)", () => {
  test("its changes are in the list, though they cannot be compared", async () => {
    if (!editor) return;
    const scenePath = "res://town.scn";
    await runWithSession<number>(editor, [
      "var town := Node3D.new()",
      'town.name = "Town"',
      "var packed := PackedScene.new()",
      "packed.pack(town)",
      "town.free()",
      `return ResourceSaver.save(packed, "${scenePath}")`,
    ]);
    const openBefore = parseJson<{ edited_scene: { path: string } }>(
      await editor.callTool("get_editor_state"),
    );
    await editor.callTool("open_scene", { path: scenePath });
    await editor.callTool("add_node", { type: "Marker3D", name: "MerchantSpot", parent_path: "." });
    const newest = await runWithSession<{ tool: string; files: unknown[]; is_binary_scene: boolean }>(
      editor,
      ["return session.history.read_day(session.history.list_days()[0])[-1]"],
    );
    expect(newest).toMatchObject({ tool: "add_node", files: [], is_binary_scene: true });
    // Saving it is no change of its own.
    await editor.callTool("save_scene");
    const last = await runWithSession<{ tool: string }>(editor, [
      "return session.history.read_day(session.history.list_days()[0])[-1]",
    ]);
    expect(last.tool).toBe("add_node");
    await editor.callTool("close_scene");
    if (openBefore.edited_scene?.path)
      await editor.callTool("open_scene", { path: openBefore.edited_scene.path });
  });
});

describe("the difference between two checkpoints", () => {
  test("goes from the older to the newer one, whichever comes first", async () => {
    if (!editor) return;
    const currentEditor = editor;
    const save = async (name: string) =>
      parseJson<{ id: number }>(await currentEditor.callTool("save_checkpoint", { name })).id;
    await editor.callTool("write_file", { path: "res://goes.txt", content: "old" });
    await editor.callTool("write_file", { path: "res://stays.txt", content: "same" });
    const older = await save("Older");
    await editor.callTool("delete_file", { path: "res://goes.txt" });
    await Bun.write(join(editor.projectPath, "comes.txt"), "new");
    const newer = await save("Newer");
    await Bun.write(join(editor.projectPath, "later.txt"), "x".repeat(3 * 1024 * 1024));
    const compared = await runWithSession<{
      names: string[];
      changes: Record<string, string>;
      now: Record<string, string>;
      too_big: boolean;
      shown: string[];
    }>(editor, [
      "var describe := func(comparison: Dictionary) -> Dictionary:",
      "\tvar found := {}",
      '\tfor change in comparison["changes"]: found[change["path"]] = change["change"]',
      "\treturn found",
      `var backwards: Dictionary = session.compare_checkpoints(${newer}, ${older})`,
      `var with_now: Dictionary = session.compare_checkpoints(session.checkpoints.PROJECT_NOW, ${newer})`,
      'var big: Dictionary = with_now["changes"].filter(func(change): return change["path"] == "res://later.txt")[0]',
      'var shown: Array = session.describe_file_change(backwards["changes"].filter(func(change): return change["path"] == "res://comes.txt")[0])["lines"].map(func(line): return line["kind"] + " " + line["text"])',
      'return {"names": [backwards["older"]["name"], backwards["newer"]["name"]], "changes": describe.call(backwards), "now": describe.call(with_now), "too_big": session.describe_file_change(big)["is_too_big"], "shown": shown}',
    ]);
    expect(compared.names).toEqual(["Older", "Newer"]);
    expect(compared.changes).toEqual({ "res://goes.txt": "deleted", "res://comes.txt": "added" });
    expect(compared.now).toEqual({ "res://later.txt": "added" });
    expect(compared.too_big).toBe(true);
    expect(compared.shown).toEqual(["added new"]);
  });
});

describe("a run of the game", () => {
  test("saves a checkpoint first, without the bridge that is only there for the run", async () => {
    if (!editor) return;
    await editor.callTool("write_file", { path: "res://before_run.txt", content: "one" });
    expect((await editor.callTool("run_game")).isError).toBe(false);
    await editor.callTool("stop_game");
    const newest = (await listCheckpoints(editor))[0];
    expect(newest).toMatchObject({ kind: "run", name: "Before playing" });
    const projectFile = await runWithSession<string>(editor, [
      `return session.checkpoints._read_stored_text(session.checkpoints._read_file_hashes(${newest?.id})["res://project.godot"])`,
    ]);
    expect(projectFile).toContain("[application]");
    expect(projectFile).not.toContain(BRIDGE_AUTOLOAD);
  });

  test("saves nothing when nothing changed since the last one", async () => {
    if (!editor) return;
    // The first run let Godot write project.godot in its own format: that is a change.
    await editor.callTool("run_game");
    await editor.callTool("stop_game");
    const before = (await listCheckpoints(editor)).length;
    await editor.callTool("run_game");
    await editor.callTool("stop_game");
    expect((await listCheckpoints(editor)).length).toBe(before);
  });

  test("many runs do not push out the ones saved every few minutes", async () => {
    if (!editor) return;
    await Bun.write(join(editor.projectPath, "runs.txt"), "auto");
    await editor.requestEditor("auto_save_checkpoint");
    for (let run = 0; run < 12; run++) {
      await Bun.write(join(editor.projectPath, "runs.txt"), `run ${run}`);
      await runWithSession(editor, ["session.save_checkpoint_before_run()", "return null"]);
    }
    const kinds = (await listCheckpoints(editor)).map((checkpoint) => checkpoint.kind);
    expect(kinds.filter((kind) => kind === "run")).toHaveLength(10);
    expect(kinds).toContain("auto");
  });
});
