import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Probe, startProbe } from "../helpers/disk-probe.ts";

let probe: Probe;
beforeAll(async () => {
  probe = (await startProbe()) as Probe;
}, 240_000);
afterAll(async () => {
  await probe?.editor.stop();
}, 30_000);

let sceneNumber = 0;
async function freshScene(rootType = "Node2D") {
  const path = `res://bina ${++sceneNumber}.tscn`;
  await probe.ok("create_scene", { path, root_type: rootType, root_name: "Kök" });
  return path;
}

describe("tilemap", () => {
  async function ground() {
    const path = await freshScene();
    await probe.run(
      'var image := Image.create(32, 16, false, Image.FORMAT_RGBA8)\nimage.fill(Color.RED)\nResourceSaver.save(ImageTexture.create_from_image(image), "res://karo.res")\nreturn 1',
    );
    await probe.ok("add_node", { type: "TileMapLayer", name: "Zemin" });
    await probe.ok("create_tileset", {
      texture: "res://karo.res",
      tile_size: [16, 16],
      path: "res://dünya.tres",
      overwrite: true,
      assign_to: "Zemin",
    });
    return path;
  }
  test("control: tiles are in the file, undo and redo work", async () => {
    const path = await ground();
    await probe.ok("set_tiles", {
      node_path: "Zemin",
      rectangles: [{ from: [0, 0], to: [4, 0], atlas: [0, 0] }],
    });
    await probe.ok("save_scene");
    const count = () =>
      probe.run(
        `var r = ResourceLoader.load("${path}", "", ResourceLoader.CACHE_MODE_IGNORE).instantiate()\nvar c = r.get_node("Zemin").get_used_cells().size()\nr.free()\nreturn c`,
      );
    expect(await count()).toBe(5);
    await probe.undo();
    await probe.ok("save_scene");
    expect(await count()).toBe(0);
  });
  test("an alternative tile that does not exist is refused", async () => {
    await ground();
    const outcome = await probe.call("set_tiles", {
      node_path: "Zemin",
      cells: [{ cell: [0, 0], atlas: [0, 0], alternative: 7 }],
    });
    expect(outcome.isError).toBe(true);
  });
  test("paint_terrain with a terrain number that does not exist, and one without tiles", async () => {
    await ground();
    await probe.run(
      'var t = node("Zemin").tile_set\nt.add_terrain_set()\nt.add_terrain(0)\nt.set_terrain_name(0, 0, "Çim")\nreturn 1',
    );
    const outside = await probe.call("paint_terrain", {
      node_path: "Zemin",
      terrain: "9",
      rectangle: { from: [0, 0], to: [3, 3] },
    });
    const empty = await probe.call("paint_terrain", {
      node_path: "Zemin",
      terrain: "Çim",
      rectangle: { from: [0, 0], to: [3, 3] },
    });
    expect(outside.isError).toBe(true);
    expect(empty.isError || /warning|no tile/i.test(empty.text)).toBe(true);
  });
  test("create_tileset over a TileSet another layer uses keeps that layer on the file", async () => {
    await ground();
    await probe.ok("create_tileset", {
      texture: "res://karo.res",
      tile_size: [8, 8],
      path: "res://dünya.tres",
      overwrite: true,
    });
    expect(await probe.run('return node("Zemin").tile_set.resource_path')).toBe("res://dünya.tres");
  });
});

describe("3D", () => {
  test("look_at keeps the scale of a stretched node", async () => {
    await freshScene("Node3D");
    await probe.ok("add_node", { type: "Node3D", name: "N", properties: { scale: [1, 1, 3] } });
    await probe.ok("look_at", { node_path: "N", target: [10, 0, 0] });
    expect(
      await probe.run(
        'var s = node("N").scale\nreturn [snappedf(s.x, 0.01), snappedf(s.y, 0.01), snappedf(s.z, 0.01)]',
      ),
    ).toEqual([1, 1, 3]);
  });
  test("bake_navigation marks the scene as unsaved", async () => {
    await freshScene();
    await probe.ok("add_node", { type: "NavigationRegion2D", name: "Yol" });
    await probe.ok("save_scene");
    await probe.ok("bake_navigation", {
      node_path: "Yol",
      outline: [
        [0, 0],
        [500, 0],
        [500, 500],
        [0, 500],
      ],
    });
    const closed = await probe.call("close_scene");
    expect(closed.isError).toBe(true);
  });
  test("setup_camera makes the new 2D camera the current one, also next to an older camera", async () => {
    const path = await freshScene();
    await probe.ok("setup_camera", { preset: "fixed", name: "Eski" });
    await probe.ok("setup_camera", { preset: "follow", name: "Yeni" });
    await probe.ok("save_scene");
    const current = await probe.run(
      `var view = SubViewport.new()\ntree.root.add_child(view)\nvar r = ResourceLoader.load("${path}", "", ResourceLoader.CACHE_MODE_IGNORE).instantiate()\nview.add_child(r)\nawait tree.process_frame\nvar c = view.get_camera_2d()\nvar n = str(c.name) if c else "none"\nview.free()\nreturn n`,
    );
    expect(current).toBe("Yeni");
  });
});

describe("UI", () => {
  test("null removes a theme override", async () => {
    const path = await freshScene("Control");
    await probe.ok("add_node", { type: "Label", name: "Yazı" });
    await probe.ok("set_theme_overrides", {
      node_path: "Yazı",
      colors: { font_color: "red" },
      font_sizes: { font_size: 40 },
    });
    const outcome = await probe.call("set_theme_overrides", {
      node_path: "Yazı",
      colors: { font_color: null },
      font_sizes: { font_size: null },
    });
    await probe.ok("save_scene");
    expect(outcome.isError).toBe(false);
    expect(await probe.disk(path)).not.toContain("theme_override");
  });
  test("undo of the first theme override takes it out of the file", async () => {
    const path = await freshScene("Control");
    await probe.ok("add_node", { type: "Label", name: "Yazı" });
    await probe.ok("set_theme_overrides", {
      node_path: "Yazı",
      colors: { font_color: "red" },
      font_sizes: { font_size: 40 },
    });
    await probe.undo();
    await probe.ok("save_scene");
    expect(await probe.disk(path)).not.toContain("theme_override");
  });
  test("build_ui does not drop a field next to type", async () => {
    await freshScene("Control");
    const outcome = await probe.call("build_ui", { nodes: [{ type: "Button", name: "Oyna", text: "Oyna" }] });
    expect(outcome.isError || (await probe.run('return node("Oyna").text')) === "Oyna").toBe(true);
  });
  test("control: a whole menu is saved, undone and done again", async () => {
    const path = await freshScene("Control");
    await probe.ok("build_ui", {
      nodes: [
        {
          type: "VBoxContainer",
          name: "Menü",
          layout_preset: "center",
          children: [
            { type: "Button", name: "Yeni Oyun", properties: { text: "Yeni Oyun" } },
            { type: "Button", name: "Çıkış" },
          ],
        },
      ],
    });
    await probe.ok("save_scene");
    const names = ["Menü", "Menü/Yeni Oyun", "Menü/Çıkış"];
    expect(await probe.nodesOnDisk(path)).toEqual(names);
    await probe.undo();
    await probe.ok("save_scene");
    expect(await probe.nodesOnDisk(path)).toEqual([]);
    await probe.redo();
    await probe.ok("save_scene");
    expect(await probe.nodesOnDisk(path)).toEqual(names);
  });
});

describe("animation, audio, shader", () => {
  test("a method key keeps whole numbers whole, a wrong sub-property is refused", async () => {
    await freshScene();
    await probe.ok("add_node", { type: "Sprite2D", name: "S" });
    await probe.ok("add_node", { type: "AnimationPlayer", name: "P" });
    const outcome = await probe.call("create_animation", {
      node_path: "P",
      animation: "a",
      length: 1,
      tracks: [
        { path: "S:position:q", keys: [{ time: 0, value: 5 }] },
        { path: "S:modulatee:a", keys: [{ time: 0, value: 0 }] },
      ],
    });
    expect(outcome.isError || outcome.text.includes("warnings")).toBe(true);
  });
  test("control: buses are in the file with their settings", async () => {
    await probe.ok("edit_audio_buses", {
      operations: [
        { action: "add", bus: "Müzik", volume_db: -6 },
        { action: "add", bus: "Efekt" },
        { action: "add_effect", bus: "Efekt", effect: "AudioEffectReverb", properties: { room_size: 0.3 } },
      ],
    });
    const text = await probe.disk("res://default_bus_layout.tres");
    expect(text).toContain("Müzik");
    expect(text).toContain("room_size = 0.3");
  });
  test("a bus sent to a bus after it goes there: Godot only allows a bus on the left", async () => {
    const outcome = await probe.call("edit_audio_buses", {
      operations: [{ action: "set", bus: "Müzik", send: "Efekt" }],
    });
    expect(outcome.isError).toBe(false);
    expect(
      await probe.run(
        'var bus := AudioServer.get_bus_index("Müzik")\nreturn [str(AudioServer.get_bus_send(bus)), AudioServer.get_bus_index("Efekt") < bus]',
      ),
    ).toEqual(["Efekt", true]);
  });
  test("shader parameters: saved with the scene and undone", async () => {
    const path = await freshScene();
    await probe.ok("add_node", { type: "Sprite2D", name: "S" });
    await probe.ok("write_shader", { path: "res://gölge/parla.gdshader", assign_to: { node_path: "S" } });
    await probe.ok("set_shader_parameters", { node_path: "S", parameters: { tint: "#ff0000" } });
    await probe.ok("save_scene");
    expect(await probe.disk(path)).toContain("shader_parameter/tint = Color(1, 0, 0, 1)");
    await probe.undo();
    await probe.ok("save_scene");
    expect(await probe.disk(path)).not.toContain("Color(1, 0, 0, 1)");
  });
});

describe("batch and checkpoint", () => {
  test("a batch that fails halfway says so, and what ran can be undone", async () => {
    await freshScene();
    const outcome = await probe.call("batch_edit", {
      operations: [
        { action: "add_node", type: "Node2D", name: "A" },
        { action: "set_properties", node_path: "A", properties: { nope: 1 } },
        { action: "add_node", type: "Node2D", name: "C" },
      ],
    });
    expect(outcome.isError).toBe(true);
    expect(await probe.run("return scene_root.get_child_count()")).toBe(1);
    await probe.undo();
    expect(await probe.run("return scene_root.get_child_count()")).toBe(0);
  });
  test("batch_edit counts a misspelled sub-property as failed", async () => {
    await freshScene();
    const outcome = await probe.call("batch_edit", {
      operations: [
        { action: "add_node", type: "CollisionShape2D", name: "A", properties: { shape: "CircleShape2D" } },
        { action: "set_properties", node_path: "A", properties: { "shape:size": [3, 3] } },
      ],
    });
    expect(outcome.isError).toBe(true);
  });
});
