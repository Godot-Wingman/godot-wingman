/**
 * Things that must never go wrong silently, against a real, headless Godot editor:
 * a failure reported as success, a path that leaves the project, a list cut short
 * without saying so.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ALL_TOOLSETS } from "../../server/src/tools/toolsets.ts";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

// A call that imports files can take longer than the usual 5 seconds; and when a test
// times out, Bun kills the editor it started.
setDefaultTimeout(60_000);

let editor: TestEditor | null = null;
/** A file next to the project folder, not inside it. */
let outsideFile = "";
const OUTSIDE_TEXT = "outside-the-project-42";

beforeAll(async () => {
  editor = await startTestEditor({ initialToolsets: ALL_TOOLSETS.map((toolset) => toolset.name) });
  if (editor) {
    outsideFile = join(editor.projectPath, "..", "outside.txt");
    await Bun.write(outsideFile, OUTSIDE_TEXT);
  }
}, 240_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

async function writeFile(testEditor: TestEditor, path: string, content: string): Promise<void> {
  const outcome = await testEditor.callTool("write_file", { path, content });
  expect(outcome.isError).toBe(false);
}

function readProjectFile(testEditor: TestEditor, relativePath: string): Promise<string> {
  return Bun.file(join(testEditor.projectPath, relativePath)).text();
}

describe("connections", () => {
  test("parallel first calls of one AI share one connection", async () => {
    if (!editor) return;
    const racer = await editor.connectOtherAi("racer");
    await Promise.all([1, 2, 3, 4].map(() => racer.callTool("get_editor_state")));
    const state = await editor.requestEditor<{ connections: { name: string }[] }>("get_session_state");
    expect(state.connections.filter((connection) => connection.name.startsWith("racer"))).toHaveLength(1);
  });
});

describe("failures are reported as failures", () => {
  test("a handler that breaks down answers with an error, not with null", async () => {
    if (!editor) return;
    // A wrong parameter type, sent past the tool's own input check.
    await expect(editor.requestEditor("get_scene_tree", { max_depth: {} })).rejects.toMatchObject({
      code: "HANDLER_FAILED",
    });
  });

  test("attach_script refuses a file that is not a script", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("attach_script", {
      node_path: "Player",
      script_path: "res://main.tscn",
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("NOT_A_SCRIPT");
  });

  test("a batch that stops halfway says what ran and what did not", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("batch_edit", {
      operations: [
        { action: "add_node", type: "Node2D", name: "BatchOne" },
        { action: "add_node", type: "NotAClass", name: "BatchTwo" },
        { action: "add_node", type: "Node2D", name: "BatchThree" },
      ],
    });
    expect(outcome.isError).toBe(true);
    const result = parseJson<{ completed: number; failed: number; skipped: number }>(outcome);
    expect(result).toMatchObject({ completed: 1, failed: 1, skipped: 1 });
    const tree = await editor.callTool("get_scene_tree");
    expect(tree.text).toContain("BatchOne");
    expect(tree.text).not.toContain("BatchThree");
  });

  test("a batch operation that breaks down counts as failed", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("batch_edit", {
      operations: [{ action: "add_node", type: "Node2D", name: {} }],
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("HANDLER_FAILED");
  });
});

describe("moving files", () => {
  test("moving a folder leaves folders with a longer name alone", async () => {
    if (!editor) return;
    await writeFile(editor, "res://zone/a.txt", "a");
    await writeFile(editor, "res://zone_old/b.txt", "b");
    await writeFile(editor, "res://zone old/c.txt", "c");
    await writeFile(
      editor,
      "res://zone_refs.txt",
      'res://zone/a.txt\nres://zone_old/b.txt\nres://zone old/c.txt\n"res://zone"\n[url]res://zone[/url] `res://zone`\n',
    );
    const outcome = await editor.callTool("move_file", { from: "res://zone", to: "res://area" });
    expect(outcome.isError).toBe(false);
    expect(await readProjectFile(editor, "zone_refs.txt")).toBe(
      'res://area/a.txt\nres://zone_old/b.txt\nres://zone old/c.txt\n"res://area"\n[url]res://area[/url] `res://area`\n',
    );
  });

  test("moving a file leaves files with a longer name alone", async () => {
    if (!editor) return;
    await writeFile(editor, "res://data.txt", "data");
    await writeFile(
      editor,
      "res://data_refs.txt",
      'res://data.txt\n"res://data.txt::Part_1"\nres://data.txt.bak\nres://data.txt_old\n[img]res://data.txt[/img] <a>res://data.txt</a> `res://data.txt` res://data.txt.\n',
    );
    const outcome = await editor.callTool("move_file", { from: "res://data.txt", to: "res://moved.txt" });
    expect(outcome.isError).toBe(false);
    expect(await readProjectFile(editor, "data_refs.txt")).toBe(
      'res://moved.txt\n"res://moved.txt::Part_1"\nres://data.txt.bak\nres://data.txt_old\n[img]res://moved.txt[/img] <a>res://moved.txt</a> `res://moved.txt` res://moved.txt.\n',
    );
  });

  test("delete_file does not count a longer name as a use", async () => {
    if (!editor) return;
    await writeFile(editor, "res://used.md", "used");
    await writeFile(editor, "res://real_user.txt", "[img]res://used.md[/img]");
    await writeFile(editor, "res://other_user.txt", '"res://used.mdx"');
    const outcome = await editor.callTool("delete_file", { path: "res://used.md" });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("res://real_user.txt");
    expect(outcome.text).not.toContain("res://other_user.txt");
  });
});

describe("new files do not make the AI wait", () => {
  async function secondsToWrite(testEditor: TestEditor, path: string): Promise<number> {
    const start = performance.now();
    await writeFile(testEditor, path, "x");
    return (performance.now() - start) / 1000;
  }

  test("right after folders were moved", async () => {
    if (!editor) return;
    for (let round = 0; round < 6; round++) {
      await writeFile(editor, `res://wait${round}/a.txt`, "a");
      await editor.callTool("move_file", { from: `res://wait${round}`, to: `res://waited${round}` });
      expect(await secondsToWrite(editor, `res://after_move_${round}.txt`)).toBeLessThan(5);
    }
  });

  test("a kind of file Godot does not list", async () => {
    if (!editor) return;
    expect(await secondsToWrite(editor, "res://notes.unlisted")).toBeLessThan(5);
  });
});

describe("paths stay inside the project", () => {
  test("reading tools refuse paths that leave the project", async () => {
    if (!editor) return;
    for (const path of [outsideFile, "res://../outside.txt", "../outside.txt", "user://anything.txt"]) {
      for (const tool of ["read_file", "read_script"]) {
        const outcome = await editor.callTool(tool, { path });
        expect({ tool, path, isError: outcome.isError }).toEqual({ tool, path, isError: true });
        expect(outcome.text).toContain("OUTSIDE_PROJECT");
        expect(outcome.text).not.toContain(OUTSIDE_TEXT);
      }
    }
  });

  test("writing tools refuse paths that leave the project", async () => {
    if (!editor) return;
    const attempts: [string, Record<string, unknown>][] = [
      ["write_file", { path: "res://../escaped.txt", content: "x" }],
      ["create_script", { path: "res://../escaped.gd" }],
      ["create_scene", { path: "res://../escaped.tscn" }],
      ["create_folder", { path: "res://../escaped_folder" }],
      ["move_file", { from: "res://player.gd", to: "res://../escaped_player.gd" }],
      ["create_resource", { type: "Gradient", path: "res://../escaped.tres" }],
      ["write_shader", { path: "res://../escaped.gdshader", code: "shader_type canvas_item;" }],
    ];
    for (const [tool, toolArguments] of attempts) {
      const outcome = await editor.callTool(tool, toolArguments);
      expect({ tool, text: outcome.text.includes("OUTSIDE_PROJECT") }).toEqual({ tool, text: true });
    }
    for (const name of ["escaped.txt", "escaped.gd", "escaped.tscn", "escaped_folder", "escaped.tres"]) {
      expect(existsSync(join(editor.projectPath, "..", name))).toBe(false);
    }
    expect(existsSync(join(editor.projectPath, "player.gd"))).toBe(true);
  });

  test("other ways of naming a project file still work", async () => {
    if (!editor) return;
    // Asked of the editor, because a temporary folder can be a link (macOS).
    const { result: absolutePath } = parseJson<{ result: string }>(
      await editor.callTool("execute_editor_script", {
        code: 'return ProjectSettings.globalize_path("res://player.gd")',
      }),
    );
    for (const path of ["player.gd", "res://./player.gd", absolutePath]) {
      const outcome = await editor.callTool("read_script", { path });
      expect({ path, isError: outcome.isError }).toEqual({ path, isError: false });
    }
  });
});

describe("saving scenes", () => {
  test("save_scene refuses a path that is not a scene", async () => {
    if (!editor) return;
    for (const path of ["not-a-path", "res://scene.txt"]) {
      const outcome = await editor.callTool("save_scene", { path });
      expect(outcome.isError).toBe(true);
      expect(outcome.text).toContain("INVALID_PATH");
    }
  });

  test("save_scene does not replace another scene without overwrite", async () => {
    if (!editor) return;
    const other = await editor.callTool("create_scene", { path: "res://other.tscn" });
    expect(other.isError).toBe(false);
    await editor.callTool("open_scene", { path: "res://main.tscn" });

    const refused = await editor.callTool("save_scene", { path: "res://other.tscn" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("ALREADY_EXISTS");

    const ownPath = await editor.callTool("save_scene", { path: "res://main.tscn" });
    expect(ownPath.isError).toBe(false);
  });

  test("unsaved scenes are found on Godot 4.5 and 4.6 too, which do not list them", async () => {
    if (!editor) return;
    const askEditor = (value: string) =>
      editor?.callTool("execute_editor_script", {
        code: `load("res://addons/godot_wingman/session/open_scene_snapshots.gd")._can_ask_editor = ${value}`,
      });
    const unsavedScenes = async () =>
      JSON.parse((await editor?.callTool("get_editor_state", {}))?.text ?? "{}").unsaved_scenes;
    await editor.callTool("open_scene", { path: "res://main.tscn" });
    await editor.callTool("save_scene", {});
    await askEditor("false");
    try {
      expect(await unsavedScenes()).toEqual([]);
      await editor.callTool("add_node", { type: "Node2D", name: "NotSavedOnOlderGodot" });
      expect(await unsavedScenes()).toEqual(["res://main.tscn"]);
      const written = await editor.callTool("write_file", { path: "res://main.tscn", content: "" });
      expect(written.text).toContain("UNSAVED_CHANGES");
      expect((await editor.callTool("close_scene", {})).text).toContain("UNSAVED_CHANGES");
    } finally {
      await askEditor('EditorInterface.has_method("get_unsaved_scenes")');
      await editor.callTool("delete_nodes", { node_paths: ["NotSavedOnOlderGodot"] });
      await editor.callTool("save_scene", {});
    }
  });

  test.each(["true", "false"])(
    "save_scene says so when Godot refuses to save (asking the editor: %s)",
    async (canAsk) => {
      if (!editor) return;
      const run = async (code: string) => {
        const outcome = await editor?.callTool("execute_editor_script", { code });
        expect(outcome?.isError).toBe(false);
      };
      const canAskEditor = `load("res://addons/godot_wingman/session/open_scene_snapshots.gd")._can_ask_editor`;
      await editor.callTool("open_scene", { path: "res://main.tscn" });
      await editor.callTool("save_scene");
      await run(`${canAskEditor} = ${canAsk} and EditorInterface.has_method("get_unsaved_scenes")`);
      try {
        // A scene inside itself: the tools refuse it, and so does Godot when it saves.
        await run(
          'var copy = load("res://main.tscn").instantiate(PackedScene.GEN_EDIT_STATE_INSTANCE)\ncopy.name = "Itself"\nscene_root.add_child(copy)\ncopy.owner = scene_root',
        );
        expect((await editor.callTool("save_scene")).text).toContain("SAVE_FAILED");
        await run('scene_root.get_node("Itself").free()');
        expect((await editor.callTool("save_scene")).isError).toBe(false);
      } finally {
        await run(`${canAskEditor} = EditorInterface.has_method("get_unsaved_scenes")`);
      }
    },
  );

  test("write_file does not replace an open scene with unsaved changes", async () => {
    if (!editor) return;
    await editor.callTool("open_scene", { path: "res://main.tscn" });
    await editor.callTool("add_node", { type: "Node2D", name: "NotSavedYet" });
    const outcome = await editor.callTool("write_file", { path: "res://main.tscn", content: "" });
    expect(outcome.text).toContain("UNSAVED_CHANGES");
    await editor.callTool("save_scene");
  });
});

describe("long trees say that they are cut", () => {
  test("get_scene_tree gives the real totals", async () => {
    if (!editor) return;
    await editor.callTool("create_scene", { path: "res://big.tscn" });
    await editor.callTool("execute_editor_script", {
      code: "for index in 800:\n\tvar child := Node2D.new()\n\tchild.name = 'Item%d' % index\n\tscene_root.add_child(child)\n\tchild.owner = scene_root",
    });
    const tree = parseJson<{ truncated: boolean; total_nodes: number; shown_nodes: number }>(
      await editor.callTool("get_scene_tree"),
    );
    expect(tree).toMatchObject({ truncated: true, total_nodes: 801, shown_nodes: 600 });
  });

  test("get_game_tree gives the real totals", async () => {
    if (!editor) return;
    await editor.callTool("open_scene", { path: "res://main.tscn" });
    const started = await editor.callTool("run_game");
    expect(started.isError).toBe(false);
    await editor.callTool("execute_game_script", {
      code: "for index in 800:\n\tvar child := Node2D.new()\n\tchild.name = 'Spawn%d' % index\n\tscene.add_child(child)",
    });
    const tree = parseJson<{ truncated: boolean; total_nodes: number; shown_nodes: number }>(
      await editor.callTool("get_game_tree"),
    );
    expect(tree.truncated).toBe(true);
    expect(tree.shown_nodes).toBe(600);
    expect(tree.total_nodes).toBeGreaterThan(800);
  });
});

describe("input errors say what is wrong", () => {
  test("a condition that never becomes true is a timeout, not a bad step", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("input_sequence", {
      steps: [{ wait_until: "false", timeout_seconds: 0.3 }],
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("WAIT_TIMED_OUT");
    expect(outcome.text).not.toContain("Details: []");
  });

  test("a condition may name a node in single quotes, as the description shows", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("input_sequence", {
      steps: [{ wait_until: "node('Player').position.x > -100000", timeout_seconds: 2 }],
    });
    expect(outcome.isError).toBe(false);
  });

  test("an unknown action is answered with the actions that exist", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("press_input", { input: "action:fly" });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("ui_accept");
    await editor.callTool("stop_game");
  });
});

// Last: a failure here damages the test project.
describe("protected files", () => {
  test("write_file and move_file leave the project file and the addon alone", async () => {
    if (!editor) return;
    const projectFileBefore = await readProjectFile(editor, "project.godot");
    for (const path of [
      "res://project.godot",
      "res://Project.godot",
      "res://./project.godot",
      "res://addons/godot_wingman/plugin.cfg",
      "res://.godot/wingman_probe.cfg",
    ]) {
      const outcome = await editor.callTool("write_file", { path, content: "; wiped" });
      expect({ path, text: outcome.text.includes("PROTECTED") }).toEqual({ path, text: true });
    }
    const aliased = await editor.callTool("write_file", { path: "res://project.godot.", content: "; wiped" });
    expect(aliased.isError).toBe(true);
    expect(await readProjectFile(editor, "project.godot")).toBe(projectFileBefore);

    const moved = await editor.callTool("move_file", { from: "res://addons", to: "res://old_addons" });
    expect(moved.text).toContain("PROTECTED");
    const deleted = await editor.callTool("delete_file", { path: "res://addons", force: true });
    expect(deleted.text).toContain("PROTECTED");
  });
});
