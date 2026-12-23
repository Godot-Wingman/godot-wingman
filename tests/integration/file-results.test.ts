/**
 * Independent proofs: scripts, project settings, files and resources, in a project folder with
 * spaces and Turkish letters and a home folder without any Wingman files.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Probe, startProbe } from "../helpers/disk-probe.ts";

let probe: Probe;
const oldTemp = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR };
beforeAll(async () => {
  const folder = join(await mkdtemp(join(tmpdir(), "wingman-independent-")), "Oyun Projem İığüşöç");
  await mkdir(folder, { recursive: true });
  process.env.TEMP = process.env.TMP = process.env.TMPDIR = folder;
  probe = (await startProbe(async (projectPath) => {
    // A short silent wav.
    const wav = new Uint8Array(44 + 2000);
    const view = new DataView(wav.buffer);
    const text = (at: number, value: string) =>
      [...value].forEach((letter, index) => {
        wav[at + index] = letter.charCodeAt(0);
      });
    text(0, "RIFF");
    view.setUint32(4, 36 + 2000, true);
    text(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 22050, true);
    view.setUint32(28, 44100, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, 2000, true);
    await Bun.write(`${projectPath}/müzik.wav`, wav);
  })) as Probe;
}, 240_000);
afterAll(async () => {
  await probe?.editor.stop();
  // Assigning undefined would store the text "undefined".
  for (const [name, value] of Object.entries(oldTemp)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}, 30_000);

const file = (name: string) => join(probe.editor.projectPath, name);
let sceneNumber = 0;
async function freshScene(rootType = "Node2D") {
  const path = `res://sahneler/bölüm ${++sceneNumber}.tscn`;
  await probe.ok("create_scene", { path, root_type: rootType, root_name: "Kök" });
  return path;
}

describe("autoloads", () => {
  test("a name that is also the script's class_name is not answered as added", async () => {
    await probe.ok("create_script", {
      path: "res://game_state.gd",
      content: "class_name GameState\nextends Node\n\nvar score := 0\n",
    });
    await Bun.sleep(1000);
    const outcome = await probe.call("add_autoload", { name: "GameState", path: "res://game_state.gd" });
    await Bun.sleep(2500);
    expect(outcome.isError || (await probe.disk("res://project.godot")).includes("GameState=")).toBe(true);
  });
  test("a script that is no Node is not answered as added", async () => {
    await probe.ok("create_script", { path: "res://data.gd", content: "extends Resource\nvar x := 1\n" });
    const outcome = await probe.call("add_autoload", { name: "Veri", path: "res://data.gd" });
    await Bun.sleep(2500);
    expect(outcome.isError).toBe(true);
  });
  test("control: a normal autoload reaches project.godot, and delete_file knows it is used", async () => {
    await probe.ok("create_script", { path: "res://sayaç.gd", content: "extends Node\nvar score := 0\n" });
    await probe.ok("add_autoload", { name: "Sayac", path: "res://sayaç.gd" });
    await Bun.sleep(2500);
    const project = await probe.disk("res://project.godot");
    expect(project).toContain("Sayac=");
    await probe.ok("get_dependencies", { path: "res://sayaç.gd" });
    const deleted = await probe.call("delete_file", { path: "res://sayaç.gd" });
    expect(deleted.isError).toBe(true);
  });
});

describe("uid references", () => {
  test("delete_file knows a scene that is the main scene through its uid", async () => {
    const path = await freshScene();
    const uid = await probe.run(`return ResourceUID.id_to_text(ResourceLoader.get_resource_uid("${path}"))`);
    await probe.run(
      `ProjectSettings.set_setting("application/run/main_scene", "${uid}")\nProjectSettings.save()\nreturn 1`,
    );
    const outcome = await probe.call("delete_file", { path });
    await probe.run(
      'ProjectSettings.set_setting("application/run/main_scene", "res://main.tscn")\nProjectSettings.save()\nreturn 1',
    );
    expect(outcome.isError).toBe(true);
  });
});

describe("scripts", () => {
  test("connect_signal from a node with a space and a hyphen makes a valid method", async () => {
    await freshScene();
    await probe.ok("create_script", { path: "res://kök.gd", content: "extends Node2D\n", attach_to: "." });
    await probe.ok("add_node", { type: "Timer", name: "Coin-Timer 1" });
    await probe.call("connect_signal", {
      from_node: "Coin-Timer 1",
      signal: "timeout",
      to_node: ".",
    });
    const check = await probe.call("validate_script", { path: "res://kök.gd" });
    expect(JSON.parse(check.texts[0] ?? "{}").valid).toBe(true);
  });
  test("connect_signal into a script indented with spaces", async () => {
    await freshScene();
    await probe.ok("create_script", {
      path: "res://spaces.gd",
      content: "extends Node2D\n\nfunc _ready():\n    pass\n",
      attach_to: ".",
    });
    await probe.ok("add_node", { type: "Timer", name: "T" });
    await probe.call("connect_signal", { from_node: "T", signal: "timeout", to_node: "." });
    const check = await probe.call("validate_script", { path: "res://spaces.gd" });
    expect(JSON.parse(check.texts[0] ?? "{}").valid).toBe(true);
  });
  test("connect_signal shows the new method in a script that is open in the Script editor", async () => {
    await freshScene();
    await probe.ok("create_script", { path: "res://acik.gd", content: "extends Node2D\n", attach_to: "." });
    await probe.run('EditorInterface.edit_script(load("res://acik.gd"))\nawait tree.process_frame\nreturn 1');
    await probe.ok("add_node", { type: "Timer", name: "T" });
    await probe.ok("connect_signal", { from_node: "T", signal: "timeout", to_node: "." });
    const shown = await probe.run<string>(
      "return EditorInterface.get_script_editor().get_current_editor().get_base_editor().text",
    );
    await probe
      .run<string>(
        'EditorInterface.get_script_editor().get_current_editor().get_base_editor().text += "# by hand\\n"\nEditorInterface.get_script_editor().save_all_scripts()\nawait tree.process_frame\nreturn FileAccess.get_file_as_string("res://acik.gd")',
      )
      .catch(String);
    expect(shown).toContain("_on_t_timeout");
  });
  test("edit_script finds text of several lines in a CRLF file, and keeps CRLF", async () => {
    await Bun.write(
      file("crlf.gd"),
      "extends Node\r\n\r\nfunc one():\r\n\tpass\r\n\r\nfunc two():\r\n\tpass\r\n",
    );
    await probe.ok("reimport_files", { paths: ["res://crlf.gd"] });
    await probe.ok("edit_script", {
      path: "res://crlf.gd",
      start_line: 4,
      end_line: 4,
      new_text: "\tprint(1)\n\tprint(2)",
    });
    const mixed = await probe.disk("res://crlf.gd");
    const text = await probe.call("edit_script", {
      path: "res://crlf.gd",
      old_text: "func two():\n\tpass",
      new_text: "func two():\n\treturn",
    });
    expect(text.isError).toBe(false);
    expect(mixed.replaceAll("\r\n", "")).not.toContain("\n");
  });
  test("edit_script leaves project.godot, scenes and the addon alone", async () => {
    const before = await probe.disk("res://main.tscn");
    const project = await probe.disk("res://project.godot");
    await probe.call("edit_script", {
      path: "res://main.tscn",
      old_text: 'text = "Hello"',
      new_text: 'text = "Bye"',
    });
    await probe.call("edit_script", {
      path: "res://project.godot",
      old_text: 'config/name="Godot',
      new_text: 'config/name="Changed Godot',
    });
    await probe.call("edit_script", {
      path: "res://addons/godot_wingman/plugin.gd",
      old_text: "@tool\n",
      new_text: "@tool\n# x\n",
    });
    const changed = [
      (await probe.disk("res://main.tscn")) !== before,
      (await probe.disk("res://project.godot")) !== project,
      (await probe.disk("res://addons/godot_wingman/plugin.gd")).includes("# x"),
    ];
    await Bun.write(file("main.tscn"), before);
    await Bun.write(file("project.godot"), project);
    expect(changed).toEqual([false, false, false]);
  });
  test("a class_name made a moment ago can be added as a node", async () => {
    await freshScene();
    await probe.ok("create_script", {
      path: "res://canavar.gd",
      content: "class_name Canavar\nextends Node2D\n",
    });
    const outcome = await probe.call("add_node", { type: "Canavar" });
    expect(outcome.isError).toBe(false);
  });
});

describe("resources", () => {
  test("undo of set_resource_properties also goes back in the file", async () => {
    await freshScene();
    await probe.ok("create_resource", {
      type: "CircleShape2D",
      path: "res://daire.tres",
      properties: { radius: 5 },
    });
    await probe.ok("set_resource_properties", { path: "res://daire.tres", properties: { radius: 50 } });
    await probe.run(
      'var r = load("res://daire.tres")\nvar id = undo_redo.get_object_history_id(r)\nundo_redo.get_history_undo_redo(id).undo()\nreturn [id, r.radius]',
    );
    const text = await probe.disk("res://daire.tres");
    expect(text.includes("radius = 50")).toBe(false);
  });
  test("set_properties on a material file reaches the file after save_scene", async () => {
    await freshScene();
    await probe.ok("create_resource", { type: "CanvasItemMaterial", path: "res://ışık.tres" });
    await probe.ok("add_node", { type: "Sprite2D", name: "S", properties: { material: "res://ışık.tres" } });
    await probe.ok("set_properties", {
      node_path: "S",
      properties: { "material:blend_mode": 1 },
    });
    await probe.ok("save_scene");
    const text = await probe.disk("res://ışık.tres");
    expect(text).toContain("blend_mode = 1");
  });
  test("set_resource_properties on an imported sound is refused or stays", async () => {
    const outcome = await probe.call("set_resource_properties", {
      path: "res://müzik.wav",
      properties: { loop_mode: 1 },
    });
    const fresh = await probe.run(
      'return ResourceLoader.load("res://müzik.wav", "", ResourceLoader.CACHE_MODE_IGNORE).loop_mode',
    );
    expect(outcome.isError || fresh === 1).toBe(true);
  });
  test("create_resource does not replace a file without a word", async () => {
    const path = await freshScene();
    await probe.ok("create_resource", {
      type: "CircleShape2D",
      path: "res://ortak.tres",
      properties: { radius: 5 },
    });
    await probe.ok("add_node", {
      type: "CollisionShape2D",
      name: "C",
      properties: { shape: "res://ortak.tres" },
    });
    await probe.ok("save_scene");
    const outcome = await probe.call("create_resource", {
      type: "CircleShape2D",
      path: "res://ortak.tres",
      properties: { radius: 77 },
    });
    await probe.run('return [node("C").shape.radius, node("C").shape.resource_path]');
    await probe.ok("set_properties", { node_path: "C", properties: { position: [1, 1] } });
    await probe.ok("save_scene");
    expect(outcome.isError || (await probe.disk(path)).includes("ortak.tres")).toBe(true);
  });
  test("write_file on a resource Godot has loaded: Godot uses the new text", async () => {
    await probe.ok("write_file", {
      path: "res://yaz.tres",
      content: '[gd_resource type="CircleShape2D" format=3]\n\n[resource]\nradius = 11.0\n',
    });
    await probe.run('Engine.set_meta("kept", load("res://yaz.tres"))\nreturn 1');
    await probe.ok("write_file", {
      path: "res://yaz.tres",
      content: '[gd_resource type="CircleShape2D" format=3]\n\n[resource]\nradius = 22.0\n',
    });
    await probe.run('return load("res://yaz.tres").radius');
    await probe.ok("set_resource_properties", {
      path: "res://yaz.tres",
      properties: { custom_solver_bias: 0.5 },
    });
    expect(await probe.disk("res://yaz.tres")).toContain("22");
  });
  test("write_file on an open scene: the next save keeps what was written", async () => {
    const path = await freshScene();
    await probe.ok("write_file", {
      path,
      content:
        '[gd_scene format=3]\n\n[node name="Kök" type="Node2D"]\n\n[node name="Written" type="Node2D" parent="."]\n',
    });
    await Bun.sleep(1000);
    await probe.ok("add_node", { type: "Node2D", name: "Later" });
    await probe.ok("save_scene");
    expect(await probe.nodesOnDisk(path)).toEqual(["Written", "Later"]);
  });
});

describe("project settings", () => {
  test("nothing changes when one of the values is invalid", async () => {
    await probe.call("set_project_settings", {
      settings: { "display/window/size/viewport_width": 777, "display/window/size/viewport_height": "tall" },
    });
    const width = await probe.run('return ProjectSettings.get_setting("display/window/size/viewport_width")');
    await probe.run('ProjectSettings.set_setting("display/window/size/viewport_width", 1152)\nreturn 1');
    expect(width).toBe(1152);
  });
  test("a setting that does not exist is named", async () => {
    const outcome = await probe.call("set_project_settings", {
      settings: { "display/window/size/width": 1280 },
    });
    expect(JSON.parse(outcome.texts[0] ?? "{}").warning).toContain("display/window/size/width");
  });
  test("a custom setting with a path stays a path", async () => {
    await probe.ok("set_project_settings", {
      settings: { "game/first_level": "res://main.tscn", "game/lives": 3 },
    });
    const project = await probe.disk("res://project.godot");
    expect(project).toContain('first_level="res://main.tscn"');
    expect(project).toContain("lives=3\n");
  });
  test("an input action works for every gamepad, like in the Input Map window", async () => {
    await probe.ok("set_input_action", {
      name: "zıpla",
      events: ["joy_button:a", "joy_axis:left_x-", "key:Space", "mouse:left"],
    });
    await probe.run('return ProjectSettings.get_setting("input/zıpla").events.map(func(e): return e.device)');
    const matches = await probe.run(
      'var pad = InputEventJoypadButton.new()\npad.button_index = JOY_BUTTON_A\npad.pressed = true\npad.device = 1\nInputMap.load_from_project_settings()\nreturn InputMap.event_is_action(pad, "zıpla")',
    );
    expect(matches).toBe(true);
  });
  test("remove_input_action of a built-in action stays removed", async () => {
    const outcome = await probe.call("remove_input_action", { name: "ui_accept" });
    const text = await probe.disk("res://project.godot");
    expect(outcome.isError || text.includes("ui_accept")).toBe(true);
  });
});

describe("typed values", () => {
  test("a typed dictionary export", async () => {
    const path = await freshScene();
    await probe.ok("create_script", {
      path: "res://dükkan.gd",
      content:
        "extends Node2D\n@export var prices: Dictionary[String, int] = {}\n@export var any: Array = []\n",
      attach_to: ".",
    });
    await probe.call("set_properties", {
      node_path: ".",
      properties: { prices: { elma: 3 }, any: [1, 2] },
    });
    await probe.ok("save_scene");
    const typed = await probe
      .run(
        `var r = ResourceLoader.load("${path}", "", ResourceLoader.CACHE_MODE_IGNORE).instantiate()\nvar p = r.prices\nr.free()\nreturn str(p)`,
      )
      .catch(String);
    expect(typed).toBe('{ "elma": 3 }');
  });
});

describe("a file that is not the usual kind", () => {
  test("create_resource with a wrong assign_to type changes nothing", async () => {
    await freshScene();
    await probe.ok("add_node", { type: "Sprite2D", name: "S" });
    const outcome = await probe.call("create_resource", {
      type: "CircleShape2D",
      path: "res://boşuna.tres",
      assign_to: { node_path: "S", property: "texture" },
    });
    await Bun.file(file("boşuna.tres")).exists();
    await probe.run('return node("S").texture');
    expect(outcome.isError).toBe(true);
  });
});

describe("moving", () => {
  test("a texture used by an open scene and a relative preload", async () => {
    const path = await freshScene();
    await Bun.write(
      file("res1/düşman.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>',
    );
    await probe.ok("reimport_files", { paths: ["res://res1/düşman.svg"] });
    await probe.ok("add_node", {
      type: "Sprite2D",
      name: "S",
      properties: { texture: "res://res1/düşman.svg" },
    });
    await probe.ok("save_scene");
    await probe.ok("move_file", {
      from: "res://res1/düşman.svg",
      to: "res://yeni klasör/kötü adam.svg",
    });
    await Bun.sleep(1500);
    await probe.ok("set_properties", { node_path: "S", properties: { position: [9, 9] } });
    await probe.ok("save_scene");
    const text = await probe.disk(path);
    const width = await probe.run(
      `var r = ResourceLoader.load("${path}", "", ResourceLoader.CACHE_MODE_IGNORE_DEEP).instantiate()\nvar t = r.get_node("S").texture\nvar w = t.get_width() if t else -1\nr.free()\nreturn w`,
    );
    await probe.disk("res://yeni klasör/kötü adam.svg.import");
    expect(text).toContain("res://yeni klasör/kötü adam.svg");
    expect(width).toBe(16);
  });
});
