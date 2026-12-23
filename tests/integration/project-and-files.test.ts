import { beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { useTestProject } from "../helpers/test-project.ts";

describe("Project tools", () => {
  const { json, ok, runInEditor, editor } = useTestProject(async (path) => {
    const plugin = join(path, "addons", "probe");
    await Bun.write(
      join(plugin, "plugin.cfg"),
      '[plugin]\nname="Probe"\nauthor="tester"\nversion="1"\ndescription="Test"\nscript="probe.gd"\n',
    );
    await Bun.write(
      join(plugin, "probe.gd"),
      '@tool\nextends EditorPlugin\nfunc _enter_tree(): set_meta("ready",true)\n',
    );
    const nested = join(path, "addons", "collection", "nested");
    await Bun.write(join(nested, "plugin.cfg"), await Bun.file(join(plugin, "plugin.cfg")).text());
    await Bun.write(join(nested, "probe.gd"), await Bun.file(join(plugin, "probe.gd")).text());
    await Bun.write(join(path, "ref.gd"), 'extends Node\nconst PlayerScript = preload("player.gd")\n');
  });
  test("launch_editor selects the open Windows project", async () => {
    const outcome = await json("launch_editor", { project_path: editor().projectPath, headless: true });
    expect(outcome.headless).toBe(true);
    expect(outcome.status).toContain("already running");
  });
  test("list_toolsets matches advertised tools", async () => {
    const result = await ok("list_toolsets");
    expect((await editor().listToolNames()).filter((toolName) => !result.includes(toolName))).toEqual([]);
  });
  test("get_guide workflow", async () => {
    expect(await ok("get_guide", { topic: "workflow" })).toContain("get_editor_state");
  });
  test("list_plugins and set_plugin_enabled round trip", async () => {
    for (const enabled of [true, false]) {
      expect((await json("set_plugin_enabled", { folder: "probe", enabled })).enabled).toBe(enabled);
      expect(
        (await json("list_plugins")).plugins.find((plugin: { folder: string }) => plugin.folder === "probe")
          .enabled,
      ).toBe(enabled);
      expect(await runInEditor('return editor.is_plugin_enabled("probe")')).toBe(enabled);
    }
  });
  test("list_plugins includes enabled nested editor plugins", async () => {
    const folder = "collection/nested";
    const outcome = await json("set_plugin_enabled", { folder, enabled: true });
    expect(outcome.enabled).toBe(true);
    expect(await runInEditor('return editor.is_plugin_enabled("collection/nested")')).toBe(true);
    const plugins = (await json("list_plugins")).plugins.map((plugin: { folder: string }) => plugin.folder);
    await ok("set_plugin_enabled", { folder, enabled: false });
    expect(plugins).toContain(folder);
  });
  test("set_main_screen shows the 3D editor", async () => {
    await ok("set_main_screen", { screen: "3D" });
    expect(
      await runInEditor("return editor.get_editor_viewport_3d(0).get_parent().is_visible_in_tree()"),
    ).toBe(true);
    await ok("set_main_screen", { screen: "2D" });
    expect(
      await runInEditor("return editor.get_editor_viewport_2d().get_parent().is_visible_in_tree()"),
    ).toBe(true);
  });
  test("select_nodes selects both requested nodes", async () => {
    expect((await json("select_nodes", { node_paths: ["Player", "Label"] })).selected).toEqual([
      "Player",
      "Label",
    ]);
    expect(
      await runInEditor("return editor.get_selection().get_selected_nodes().map(func(n):return str(n.name))"),
    ).toEqual(["Player", "Label"]);
  });
  test("select_nodes keeps selection on bad path", async () => {
    await ok("select_nodes", { node_paths: ["Label"] });
    expect((await editor().callTool("select_nodes", { node_paths: ["Player", "Missing"] })).isError).toBe(
      true,
    );
    expect(
      await runInEditor("return editor.get_selection().get_selected_nodes().map(func(n):return str(n.name))"),
    ).toEqual(["Label"]);
  });
  test("get_audio_buses reads mute, gain and disabled effect", async () => {
    await runInEditor(`AudioServer.add_bus()
var i = AudioServer.bus_count-1
AudioServer.set_bus_name(i,"FX")
AudioServer.set_bus_mute(i,true)
AudioServer.set_bus_volume_db(i,-4.5)
AudioServer.add_bus_effect(i,AudioEffectDelay.new())
AudioServer.set_bus_effect_enabled(i,0,false)`);
    expect((await json("get_audio_buses")).buses.at(-1)).toMatchObject({
      name: "FX",
      mute: true,
      volume_db: -4.5,
      effects: ["0: AudioEffectDelay (disabled)"],
    });
  });
  test("get_dependencies accepts absolute Windows project path", async () => {
    expect(
      (await json("get_dependencies", { path: join(editor().projectPath, "main.tscn") })).uses,
    ).toContain("res://player.gd");
  });
  test("get_dependencies finds relative preload", async () => {
    expect(await runInEditor('return load("res://ref.gd").PlayerScript.resource_path')).toBe(
      "res://player.gd",
    );
    const outcome = await json("get_dependencies", { path: "res://player.gd" });
    expect(outcome.used_by).toContain("res://main.tscn");
    expect(outcome.used_by.sort()).toEqual(["res://main.tscn", "res://ref.gd"]);
  });
  test("set_input_action saves Ctrl++ with Ctrl held", async () => {
    await json("set_input_action", { name: "zoom_in", events: ["key:Ctrl++"] });
    expect(
      await runInEditor('return ProjectSettings.get_setting("input/zoom_in").events[0].ctrl_pressed'),
    ).toBe(true);
  });
  test("remove_input_action persists removal of custom action", async () => {
    await ok("set_input_action", { name: "dash", events: ["key:Space"] });
    const file = Bun.file(join(editor().projectPath, "project.godot"));
    expect(await file.text()).toContain("dash");
    await ok("remove_input_action", { name: "dash" });
    expect(await file.text()).not.toContain("dash");
  });
  test("remove_input_action does not promise removal of a built-in that comes back", async () => {
    const removal = await editor().callTool("remove_input_action", { name: "ui_accept" });
    if (removal.isError) return;
    try {
      await ok("run_game");
      expect(
        (await json("execute_game_script", { code: 'return InputMap.has_action("ui_accept")' })).result,
      ).toBe(false);
    } finally {
      await editor().callTool("stop_game");
    }
  }, 20000);
});

describe("Saving and undo", () => {
  const { ok, runInEditor, undo, editor } = useTestProject(async (path) => {
    await Bun.write(join(path, "dep.gd"), "extends Node\n");
    await Bun.write(join(path, "dependent.gd"), 'extends Node\nconst D=preload("dep.gd")\n');
    await Bun.write(join(path, "old.txt"), "old");
    await Bun.write(join(path, "old.txt copy.txt"), "separate");
    await Bun.write(join(path, "reader.gd"), 'extends Node\nconst FILE="res://old.txt copy.txt"\n');
  });
  test("rename_node keeps animation track pointed at renamed node", async () => {
    await ok("add_node", { type: "AnimationPlayer", name: "AP" });
    await ok("create_animation", {
      node_path: "AP",
      animation: "move",
      tracks: [{ path: "Player:position", keys: [{ time: 0, value: [10, 30] }] }],
    });
    await ok("rename_node", { node_path: "Player", new_name: "Hero" });
    const path = await runInEditor('return str(node("AP").get_animation("move").track_get_path(0))');
    await undo();
    expect(path).toBe("Hero:position");
  });
  test("delete_nodes undo restores owner and saved subtree", async () => {
    await ok("delete_nodes", { node_paths: ["Player"] });
    await undo();
    expect(await runInEditor('return node("Player/Sprite2D")!=null')).toBe(true);
    const owned = await runInEditor('return node("Player").owner == scene_root');
    await ok("save_scene");
    const file = await Bun.file(join(editor().projectPath, "main.tscn")).text();

    expect({
      owned,
      player: file.includes('[node name="Player"'),
      sprite: file.includes('[node name="Sprite2D"'),
    }).toEqual({ owned: true, player: true, sprite: true });
  });
  test("move_file leaves a different filename containing spaces alone", async () => {
    await ok("move_file", { from: "res://old.txt", to: "res://new.txt" });
    expect(await Bun.file(join(editor().projectPath, "reader.gd")).text()).toContain(
      "res://old.txt copy.txt",
    );
  });
  test("move_file updates relative preload or refuses the move", async () => {
    expect(await runInEditor('return load("res://dependent.gd").D.resource_path')).toBe("res://dep.gd");
    const outcome = await editor().callTool("move_file", { from: "res://dep.gd", to: "res://stuff/dep.gd" });
    expect(outcome.isError).toBe(false);
    expect(await Bun.file(join(editor().projectPath, "dependent.gd")).text()).toContain("stuff/dep.gd");
  });
  test("set_project_settings makes no hidden partial change on failure", async () => {
    const key = "application/config/name";
    const before = await runInEditor('return ProjectSettings.get_setting("application/config/name")');
    const outcome = await editor().callTool("set_project_settings", {
      settings: { [key]: "Lost", "display/window/size/viewport_width": "no" },
    });
    expect(outcome.isError).toBe(true);
    await ok("set_input_action", { name: "walk", events: ["key:W"] });
    const file = await Bun.file(join(editor().projectPath, "project.godot")).text();
    expect(file).toContain(`config/name="${before}"`);
  });
});

describe("Signals and project files", () => {
  const { json, ok, runInEditor, editor } = useTestProject(async (path) => {
    await Bun.write(join(path, "thing.gd"), "extends Node\n");
    await Bun.write(join(path, "reader.gd"), 'extends Node\nconst Thing=preload("res://thing.gd")\n');
  });
  beforeAll(async () => {
    await ok("add_node", { type: "Button", name: "Button" });
  });
  test("disconnect_signal disconnects the saved connection shown by list_signals", async () => {
    await runInEditor('node("Button").pressed.connect(node("Player").hide)');
    await ok("connect_signal", { from_node: "Button", signal: "pressed", to_node: "Label", method: "hide" });
    const args = { node_path: "Button", only_connected: true };
    const before = await json("list_signals", args);
    expect(before.signals[0].connected_to).toEqual(["hide() on Label"]);
    const outcome = await editor().callTool("disconnect_signal", {
      from_node: "Button",
      signal: "pressed",
      method: "hide",
    });
    expect(outcome.text).toContain("SEVERAL_CONNECTIONS");
  });
  test("connect_signal generated method accepts bound arguments", async () => {
    const outcome = await json("connect_signal", {
      from_node: "Button",
      signal: "pressed",
      to_node: "Player",
      method: "_choose",
      binds: ["blue"],
    });
    expect(outcome.method_created_in_script).toBe(true);
    const call = await runInEditor(`var script=load("res://player.gd")
var methods=script.get_script_method_list().filter(func(m):return m.name=="_choose")
var c=node("Button").pressed.get_connections().filter(func(c):return c.callable.get_method()=="_choose")
return [methods[0].args.size(),c[0].callable.get_bound_arguments_count()]`);
    expect(call).toEqual([1, 1]);
  });
  test("connect_signal reuses a method already declared on a non-tool script", async () => {
    const args = { from_node: "Button", signal: "button_up", to_node: "Player", method: "_on_release" };
    await ok("connect_signal", args);
    await ok("disconnect_signal", { from_node: args.from_node, signal: args.signal, method: args.method });
    await ok("connect_signal", args);
    const text = await Bun.file(join(editor().projectPath, "player.gd")).text();
    expect(text.match(/func _on_release/g)).toHaveLength(1);
  });
  test("move_file uses actual Windows casing for reference updates", async () => {
    if (process.platform !== "win32") return;
    const outcome = await editor().callTool("move_file", { from: "res://THING.gd", to: "res://renamed.gd" });
    expect(outcome.isError).toBe(false);
    expect(await Bun.file(join(editor().projectPath, "reader.gd")).text()).toContain("res://renamed.gd");
  });
  test("edit_audio_buses failed add leaves no phantom bus", async () => {
    const outcome = await editor().callTool("edit_audio_buses", {
      operations: [{ action: "add", bus: "Music", send: "Missing" }],
    });
    expect(outcome.isError).toBe(true);
    expect(await runInEditor('return AudioServer.get_bus_index("Music")')).toBe(-1);
  });
});
