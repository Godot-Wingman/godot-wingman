/** What a second look at 0.6.3 found: reading loosely must never change something that was not meant. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor();
  if (!editor) return;
  await editor.callTool("create_scene", {
    path: "res://review.tscn",
    root_type: "Node2D",
    root_name: "Main",
  });
  await editor.callTool("add_node", { type: "Sprite2D", name: "Player" });
  await editor.callTool("add_node", { type: "Node2D", name: "Main" });
  await editor.callTool("add_node", { type: "Sprite2D", name: "Player", parent_path: "Main" });
  await editor.callTool("add_node", { type: "Panel", name: "Box" });
  await editor.callTool("save_scene");
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

const CONDITION = 'extends Node\n\nfunc run():\n\tif true:\n\t\tprint("before")\n\t\tprint("old")\n';

async function edit(
  source: string,
  fields: Record<string, unknown>,
): Promise<{ text: string; file: string }> {
  await editor?.callTool("create_script", { path: "res://edited.gd", content: source, overwrite: true });
  const answer = await editor?.callTool("edit_script", { path: "res://edited.gd", ...fields });
  return {
    text: answer?.text ?? "",
    file: (await Bun.file(join(editor?.projectPath ?? "", "edited.gd")).text()).replaceAll("\r\n", "\n"),
  };
}

async function runInEditor<Result>(code: string): Promise<Result | undefined> {
  return (await editor?.requestEditor<{ result: Result }>("execute_script", { code }))?.result;
}

describe("edit_script", () => {
  test.each([
    ["exact old text", { old_text: '\t\tprint("old")', new_text: '        print("new")' }],
    ["old text without indentation", { old_text: 'print("old")', new_text: 'print("new")' }],
    ["both with spaces", { old_text: '        print("old")', new_text: '        print("new")' }],
    ["two spaces a level", { old_text: '\t\tprint("old")', new_text: '    print("new")' }],
    ["lines", { start_line: 6, new_text: '        print("new")' }],
  ])("keeps new code inside its block: %s", async (_name, fields) => {
    if (!editor) return;
    const { file } = await edit(CONDITION, fields);
    expect(file).toBe(CONDITION.replace("old", "new"));
  });

  test("does not guess when the spaces could mean two depths", async () => {
    if (!editor) return;
    const { text } = await edit(CONDITION, {
      old_text: 'print("old")',
      new_text: 'print("new")\n    print("x")',
    });
    expect(text).toContain("cannot parse");
  });

  test("a match branch is not a line number", async () => {
    if (!editor) return;
    const source =
      'extends Node\n\nfunc describe(n):\n\tmatch n:\n\t\t0: return "zero"\n\t\t2: return "two"\n';
    const { text, file } = await edit(source, { old_text: '1: return "zero"', new_text: '1: return "one"' });
    expect(text).toContain("TEXT_NOT_FOUND");
    expect(file).toBe(source);
  });
});

describe("work that is not saved", () => {
  test("open_scene cannot throw it away: only close_scene asks for that", async () => {
    if (!editor) return;
    await editor.callTool("set_properties", { node_path: "Box", properties: { position: [7, 7] } });
    await editor
      .callTool("open_scene", { path: "res://review.tscn", discard_changes: true })
      .catch(() => null);
    await editor.callTool("open_scene", { path: "res://review.tscn" });
    expect((await editor.callTool("get_properties", { node_path: "Box" })).text).toContain("(7, 7)");
  });

  test("a script typed in Godot and not saved stays when its node is looked at", async () => {
    if (!editor) return;
    await editor.callTool("create_script", {
      path: "res://typed.gd",
      content: "extends Sprite2D\n\nvar speed = 10\n",
      attach_to: "Player",
    });
    const read =
      'var script = load("res://typed.gd")\nEditorInterface.edit_script(script)\nawait tree.process_frame\n';
    const editorText = "EditorInterface.get_script_editor().get_current_editor().get_base_editor()";
    await runInEditor(
      `${read}var box = ${editorText}\nbox.text = box.text.replace("10", "20")\nscript.source_code = box.text`,
    );
    await editor.callTool("get_properties", { node_path: "Player" });
    expect(await runInEditor<string[]>(`${read}return [script.source_code, ${editorText}.text]`)).toEqual([
      expect.stringContaining("speed = 20"),
      expect.stringContaining("speed = 20"),
    ]);
  });
});

describe("names and values", () => {
  test("an absolute path starts at the root, a relative one below it", async () => {
    if (!editor) return;
    await editor.callTool("set_properties", { node_path: "/root/Main/Player", properties: { flip_h: true } });
    await editor.callTool("set_properties", { node_path: "Main/Player", properties: { flip_v: true } });
    expect(
      await runInEditor<boolean[]>(
        'var outer = scene_root.get_node("Player")\nvar inner = scene_root.get_node("Main/Player")\nreturn [outer.flip_h, outer.flip_v, inner.flip_h, inner.flip_v]',
      ),
    ).toEqual([true, false, false, true]);
  });

  test("a constant of another enum is not a choice of this property", async () => {
    if (!editor) return;
    const set = (value: string) =>
      editor?.callTool("set_properties", { node_path: "Box", properties: { mouse_filter: value } });
    expect((await set("Control.SIZE_EXPAND_FILL"))?.isError).toBe(true);
    expect((await set("SIZE_FILL"))?.isError).toBe(true);
    expect((await set("Control.MOUSE_FILTER_IGNORE"))?.isError).toBe(false);
  });

  test("two numbers are not a rectangle", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("set_properties", {
      node_path: "Player",
      properties: { region_rect: [10, 20] },
    });
    expect(outcome.isError).toBe(true);
  });

  test("_run() is waited for", async () => {
    if (!editor) return;
    const answer = await editor.callTool("execute_editor_script", {
      code: 'func _run():\n\tawait tree.process_frame\n\toutput("finished")',
    });
    expect(answer.text).toContain("finished");
  });
});

describe("a second list", () => {
  async function setAndRead(node: string, properties: Record<string, unknown>): Promise<unknown> {
    const answer = await editor?.callTool("set_properties", { node_path: node, properties });
    if (answer?.isError) return "refused";
    return runInEditor(`return scene_root.get_node("${node}").get("${Object.keys(properties)[0]}")`);
  }

  test.each([
    ["size_flags_horizontal", "SIZE_EXPAND | SIZE_FILL", 3],
    ["size_flags_horizontal", "Fill, Expand", 3],
    ["size_flags_horizontal", "expand_fill", 3],
    ["size_flags_horizontal", "shrink_end", 8],
    ["size_flags_horizontal", "SHRINK_BEGIN", 0],
    ["process_mode", "unpausable", "refused"],
    ["process_mode", "when_paused", 2],
    ["process_mode", "PROCESS_MODE_ALWAYS", 3],
    ["anchors_preset", "bottom_center", 7],
    ["anchors_preset", "center", 8],
    ["anchors_preset", "full rect", 15],
    ["mouse_filter", "FOCUS_ALL", "refused"],
    ["mouse_filter", "ignore", 2],
  ])("%s: %s", async (property, value, wanted) => {
    if (!editor) return;
    expect(await setAndRead("Box", { [property]: value })).toBe(wanted);
  });

  test("a material that is 'shaded' is not made unshaded", async () => {
    if (!editor) return;
    await editor.callTool("set_properties", {
      node_path: "Box",
      properties: { material: "CanvasItemMaterial" },
    });
    const set = (value: string) =>
      editor?.callTool("set_properties", { node_path: "Box", properties: { "material:light_mode": value } });
    expect((await set("shaded"))?.isError).toBe(true);
    expect((await set("unshaded"))?.isError).toBe(false);
    expect((await set("LIGHT_MODE_LIGHT_ONLY"))?.isError).toBe(false);
  });

  test("lists and tables given as text become the same as real ones", async () => {
    if (!editor) return;
    await editor.callTool("create_script", {
      path: "res://spots.gd",
      content:
        "extends Node2D\n\n@export var spots: Array[Vector2]\n@export var stats: Dictionary\n@export var numbers: Array\n",
    });
    await editor.callTool("add_node", { type: "Node2D", name: "Spots" });
    await editor.callTool("attach_script", { node_path: "Spots", script_path: "res://spots.gd" });
    const outcome = await editor.callTool("set_properties", {
      node_path: "Spots",
      properties: { spots: "[[1,2],[3,4]]", stats: '{"hp": 3}', numbers: "[1, 2]" },
    });
    expect(outcome.isError).toBe(false);
    expect(
      await runInEditor<string[]>(
        'var spots = scene_root.get_node("Spots")\nreturn [var_to_str(spots.get("spots")), var_to_str(spots.get("stats")).replace("\\n", ""), var_to_str(spots.get("numbers"))]',
      ),
    ).toEqual(["Array[Vector2]([Vector2(1, 2), Vector2(3, 4)])", '{"hp": 3}', "[1, 2]"]);
  });

  test("a value of another kind is refused instead of becoming 0", async () => {
    if (!editor) return;
    expect(await setAndRead("Box", { rotation: "Vector2(10, 20)" })).toBe("refused");
    expect(await setAndRead("Box", { size: "Vector2i(90, 80)" })).not.toBe("refused");
  });
});

describe("files changed while the AI works", () => {
  test("a scene whose file nobody touched is not loaded again", async () => {
    if (!editor) return;
    await Bun.write(
      join(editor.projectPath, "written.tscn"),
      '[gd_scene format=3]\n\n[node name="Root" type="Node2D"]\n\n[node name="Child" type="Node2D" parent="."]\nposition = Vector2(0, 0)\n',
    );
    await editor.callTool("open_scene", { path: "res://written.tscn" });
    await runInEditor(
      'var made = Node2D.new()\nmade.name = "Made"\nscene_root.add_child(made)\nmade.owner = scene_root',
    );
    const again = await editor.callTool("open_scene", { path: "res://written.tscn" });
    expect(again.text).not.toContain("loaded again");
    expect((await editor.callTool("get_scene_tree")).text).toContain("Made");
    // The old name of a renamed node is a mistake of the AI, not a change outside.
    await editor.callTool("rename_node", { node_path: "Child", new_name: "Renamed" });
    const old = await editor.callTool("get_properties", { node_path: "Child" });
    expect(old.text).toContain("NODE_NOT_FOUND");
    await editor.callTool("save_scene");
    await editor.callTool("open_scene", { path: "res://review.tscn" });
  });

  test("undoing an edit does not undo the edit of someone else", async () => {
    if (!editor) return;
    await editor.callTool("create_script", {
      path: "res://shared.gd",
      content: "extends Node\n\nvar a := 1\nvar b := 1\n",
      overwrite: true,
    });
    const [, other] = await Promise.all([
      editor.callTool("edit_script", {
        path: "res://shared.gd",
        old_text: "var a := 1",
        new_text: "var a: ClassNobodyKnows",
        revert_on_error: true,
      }),
      Bun.sleep(150).then(() =>
        editor?.callTool("edit_script", {
          path: "res://shared.gd",
          old_text: "var b := 1",
          new_text: "var b := 2",
        }),
      ),
    ]);
    expect(other?.text).toContain("edited");
    expect(await Bun.file(join(editor.projectPath, "shared.gd")).text()).toContain("var b := 2");
  });
});

describe("edit_script, second list", () => {
  const SOURCE = 'extends Node\n\nfunc run():\n\tprint("a")\n';

  test("a whole new file wins over unused line numbers", async () => {
    if (!editor) return;
    const { file } = await edit(SOURCE, {
      content: "extends Node2D\n",
      start_line: 1,
      end_line: 1,
      old_text: "",
      new_text: "",
    });
    expect(file).toBe("extends Node2D\n");
  });

  test("two different ways at once are refused", async () => {
    if (!editor) return;
    const { text, file } = await edit(SOURCE, {
      old_text: 'print("a")',
      new_text: 'print("b")',
      edits: [{ old_text: "func run", new_text: "func walk" }],
    });
    expect(text).toContain("SEVERAL_WAYS_TO_EDIT");
    expect(file).toBe(SOURCE);
  });

  test("numbers that belong to the code are kept", async () => {
    if (!editor) return;
    const source = "extends Node\n\nfunc run(n):\n\tmatch n:\n\t\t1: print(1)\n";
    const { file } = await edit(source, { old_text: "        1: print(1)", new_text: "        2: print(1)" });
    expect(file).toBe(source.replace("1: print", "2: print"));
  });

  test("spaces inside a text stay spaces", async () => {
    if (!editor) return;
    const long = 'extends Node\n\nvar help := """\nkeys\n"""\n\nfunc run():\n\tprint("Score")\n';
    expect((await edit(long, { old_text: "keys", new_text: "keys\n    press A" })).file).toBe(
      long.replace("keys", "keys\n    press A"),
    );
    expect((await edit(long, { old_text: "Score", new_text: "    Score" })).file).toBe(
      long.replace("Score", "    Score"),
    );
  });

  test("a file with spaces gets spaces", async () => {
    if (!editor) return;
    const spaces = 'extends Node\n\nfunc run():\n    if true:\n        print("a")\n';
    const { file } = await edit(spaces, {
      old_text: '\t\tprint("a")',
      new_text: '\t\tprint("b")\n\t\tprint("c")',
    });
    expect(file).toBe(spaces.replace('print("a")', 'print("b")\n        print("c")'));
  });

  test("an EditorScript with spaces runs, and get_nodes_in_group is there", async () => {
    if (!editor) return;
    const answer = await editor.callTool("execute_editor_script", {
      code: 'func _run():\n    output("size %d" % get_nodes_in_group("nobody").size())',
    });
    expect(answer.text).toContain("size 0");
  });
});

test("a long checkpoint name is shortened, not refused", async () => {
  if (!editor) return;
  const answer = await editor.callTool("save_checkpoint", { name: `Menu works ${"and more ".repeat(12)}` });
  expect(answer.isError).toBe(false);
  expect(answer.text).toContain("Menu works and more");
});

test("closing a scene without saving and opening it again gives what the file has", async () => {
  if (!editor) return;
  await editor.callTool("create_scene", {
    path: "res://given_up.tscn",
    root_type: "Node2D",
    root_name: "Root",
  });
  await editor.callTool("save_scene");
  await editor.callTool("add_node", { type: "Node2D", name: "NotSaved" });
  const path = join(editor.projectPath, "given_up.tscn");
  await Bun.write(path, `${await Bun.file(path).text()}\n[node name="Outside" type="Node2D" parent="."]\n`);
  expect((await editor.callTool("get_properties", { node_path: "Outside" })).text).toContain(
    "SCENE_CHANGED_OUTSIDE",
  );
  // Not loaded by itself: that would lose the node that is not saved.
  await editor.callTool("open_scene", { path: "res://given_up.tscn" });
  expect((await editor.callTool("get_scene_tree")).text).toContain("NotSaved");
  await editor.callTool("close_scene", { discard_changes: true });
  await editor.callTool("open_scene", { path: "res://given_up.tscn" });
  const tree = (await editor.callTool("get_scene_tree")).text;
  expect(tree).toContain("Outside");
  expect(tree).not.toContain("NotSaved");
});

describe("a third list", () => {
  test("a line can be added after the last one", async () => {
    if (!editor) return;
    const { file } = await edit("extends Node\nfunc run():\n\tpass", {
      start_line: 4,
      end_line: 3,
      new_text: "\tprint(1)",
    });
    expect(file).toBe("extends Node\nfunc run():\n\tpass\n\tprint(1)");
    const spaces = await edit("extends Node\nfunc run():\n\tpass", {
      start_line: 4,
      end_line: 3,
      new_text: "    print(1)",
    });
    expect(spaces.text).not.toContain("HANDLER_FAILED");
  });

  test("replace_all indents new code like the file", async () => {
    if (!editor) return;
    const source = "extends Node\n\nfunc one():\n\tpass\n\nfunc two():\n\tpass\n";
    const { file } = await edit(source, { old_text: "\tpass", new_text: "    print(1)", replace_all: true });
    expect(file).toBe(source.replaceAll("pass", "print(1)"));
  });

  test("no name at all does not clear the flags", async () => {
    if (!editor) return;
    const set = (value: string) =>
      editor?.callTool("set_properties", { node_path: "Box", properties: { size_flags_horizontal: value } });
    expect((await set("|"))?.isError).toBe(true);
  });

  test("a rotation is still a transform", async () => {
    if (!editor) return;
    await editor.callTool("add_node", { type: "Node3D", name: "Solid" });
    const answer = await editor.callTool("set_properties", {
      node_path: "Solid",
      properties: { transform: "Basis(1, 0, 0, 0, 1, 0, 0, 0, 1)" },
    });
    expect(answer.isError).toBe(false);
  });

  test("validate_script says when it checked text that is not saved", async () => {
    if (!editor) return;
    await editor.callTool("create_script", {
      path: "res://half.gd",
      content: "extends Node\n\nvar a := 1\n",
    });
    await runInEditor(
      'var script = load("res://half.gd")\nEditorInterface.edit_script(script)\nawait tree.process_frame\nvar box = EditorInterface.get_script_editor().get_current_editor().get_base_editor()\nbox.text = box.text.replace("1", "2")\nscript.source_code = box.text',
    );
    await Bun.write(join(editor.projectPath, "half.gd"), "extends Node\n\nvar a := := 1\n");
    expect((await editor.callTool("validate_script", { path: "res://half.gd" })).text).toContain("not saved");
  });
});

describe("saving over a scene file that was changed outside Godot", () => {
  const PATH = "res://shared_scene.tscn";
  const onDisk = () => Bun.file(join(editor?.projectPath ?? "", "shared_scene.tscn"));

  beforeAll(async () => {
    await editor?.callTool("toggle_toolsets", { enable: ["play", "filesystem"] });
  });

  async function openAndChangeOutside(): Promise<void> {
    await editor?.callTool("create_scene", {
      path: PATH,
      root_type: "Node2D",
      root_name: "Root",
      overwrite: true,
    });
    await editor?.callTool("add_node", { type: "Node2D", name: "Theirs", properties: { position: [1, 1] } });
    await editor?.callTool("add_node", { type: "Node2D", name: "Mine" });
    expect((await editor?.callTool("save_scene"))?.isError).toBe(false);
    const text = await onDisk().text();
    expect(text).toContain("Vector2(1, 1)");
    await Bun.write(
      join(editor?.projectPath ?? "", "shared_scene.tscn"),
      text.replace("Vector2(1, 1)", "Vector2(55, 1)"),
    );
  }

  test("save_scene and run_game refuse, and overwrite is the way through", async () => {
    if (!editor) return;
    await openAndChangeOutside();
    await editor.callTool("set_properties", { node_path: "Mine", properties: { position: [9, 9] } });
    expect((await editor.callTool("save_scene")).text).toContain("SCENE_CHANGED_OUTSIDE");
    expect((await editor.callTool("run_game", { scene: PATH })).text).toContain("SCENE_CHANGED_OUTSIDE");
    expect(await onDisk().text()).toContain("Vector2(55, 1)");
    expect((await editor.callTool("save_scene", { overwrite: true })).isError).toBe(false);
    expect(await onDisk().text()).toContain("Vector2(9, 9)");
    expect((await editor.callTool("save_scene")).isError).toBe(false);
  }, 60_000);

  test.each([
    ["open_scene", () => editor?.callTool("open_scene", { path: PATH })],
    [
      "Godot itself",
      () => runInEditor(`EditorInterface.reload_scene_from_path("${PATH}")\nawait tree.process_frame`),
    ],
    [
      "write_file",
      async () => editor?.callTool("write_file", { path: PATH, content: await onDisk().text() }),
    ],
    [
      "another tab",
      async () => {
        await editor?.callTool("open_scene", { path: PATH });
        await editor?.callTool("open_scene", { path: "res://review.tscn" });
        await editor?.callTool("open_scene", { path: PATH });
      },
    ],
  ])("after loading it again with %s, saving works", async (_name, load) => {
    if (!editor) return;
    await openAndChangeOutside();
    await load();
    await editor.callTool("set_properties", { node_path: "Mine", properties: { position: [9, 9] } });
    const saved = await editor.callTool("save_scene");
    expect(saved.text).not.toContain("SCENE_CHANGED_OUTSIDE");
    const text = await onDisk().text();
    expect(text).toContain("Vector2(55, 1)");
    expect(text).toContain("Vector2(9, 9)");
  });

  test("moving a file the scene uses does not block saving", async () => {
    if (!editor) return;
    await editor.callTool("create_scene", {
      path: PATH,
      root_type: "Node2D",
      root_name: "Root",
      overwrite: true,
    });
    await editor.callTool("create_script", {
      path: "res://moved.gd",
      content: "extends Node2D\n",
      attach_to: ".",
    });
    await editor.callTool("save_scene");
    expect(
      (await editor.callTool("move_file", { from: "res://moved.gd", to: "res://moved_here.gd" })).isError,
    ).toBe(false);
    await editor.callTool("add_node", { type: "Node2D", name: "After" });
    expect((await editor.callTool("save_scene")).text).toContain('"saved"');
    expect(await onDisk().text()).toContain("moved_here.gd");
  });
});
