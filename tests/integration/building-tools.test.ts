/**
 * End-to-end tests of the phase 4 toolsets (animation, tilemap, ui, 3d, shader, audio,
 * import options, export) against a real, headless Godot editor. The tests run in order
 * and build on each other; the 3D tests come last because they open a new 3D scene.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { ALL_TOOLSETS } from "../../server/src/tools/toolsets.ts";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor({ initialToolsets: ALL_TOOLSETS.map((toolset) => toolset.name) });
}, 240_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

async function callAndExpectSuccess(
  name: string,
  toolArguments: Record<string, unknown> = {},
): Promise<string> {
  if (!editor) throw new Error("No editor");
  const outcome = await editor.callTool(name, toolArguments);
  if (outcome.isError) {
    throw new Error(`${name} failed: ${outcome.text}`);
  }
  return outcome.text;
}

describe("animation", () => {
  test("create_animation makes tracks and keys that get_animation shows", async () => {
    if (!editor) return;
    await callAndExpectSuccess("add_node", { type: "AnimationPlayer", name: "AnimationPlayer" });
    const created = JSON.parse(
      await callAndExpectSuccess("create_animation", {
        node_path: "AnimationPlayer",
        animation: "bounce",
        length: 1,
        loop_mode: "linear",
        tracks: [
          {
            path: "Player:position",
            keys: [
              { time: 0, value: [100, 200] },
              { time: 1, value: [300, 200] },
            ],
          },
          { path: "Label:visible", update_mode: "discrete", keys: [{ time: 0.5, value: false }] },
        ],
      }),
    );
    expect(created.tracks).toBe(2);
    const animation = JSON.parse(
      await callAndExpectSuccess("get_animation", { node_path: "AnimationPlayer", animation: "bounce" }),
    );
    expect(animation.loop_mode).toBe("linear");
    expect(animation.tracks[0].path).toBe("Player:position");
    expect(animation.tracks[0].keys).toEqual(["0.0: Vector2(100, 200)", "1.0: Vector2(300, 200)"]);
    expect(animation.tracks[1].update_mode).toBe("discrete");
  });

  test("preview_animation shows the pose at a moment", async () => {
    if (!editor) return;
    const preview = JSON.parse(
      await callAndExpectSuccess("preview_animation", {
        node_path: "AnimationPlayer",
        animation: "bounce",
        time: 0.5,
      }),
    );
    expect(preview.values["Player:position"]).toBe("Vector2(200, 200)");
    await callAndExpectSuccess("preview_animation", {
      node_path: "AnimationPlayer",
      animation: "bounce",
      time: 0,
    });
  });

  test("edit_animation removes keys and checks value types", async () => {
    if (!editor) return;
    await callAndExpectSuccess("edit_animation", {
      node_path: "AnimationPlayer",
      animation: "bounce",
      remove_keys: [{ path: "Player:position", time: 1 }],
    });
    const animation = JSON.parse(
      await callAndExpectSuccess("get_animation", { node_path: "AnimationPlayer", animation: "bounce" }),
    );
    expect(animation.tracks[0].keys).toHaveLength(1);
    const wrongValue = await editor.callTool("edit_animation", {
      node_path: "AnimationPlayer",
      animation: "bounce",
      tracks: [{ path: "Player:position", keys: [{ time: 0.2, value: "not a vector" }] }],
    });
    expect(wrongValue.isError).toBe(true);
    expect(wrongValue.text).toContain("Vector2");
  });

  test("setup_animation_state_machine builds states and transitions", async () => {
    if (!editor) return;
    await callAndExpectSuccess("create_animation", {
      node_path: "AnimationPlayer",
      animation: "idle",
      length: 0.5,
    });
    await callAndExpectSuccess("add_node", { type: "AnimationTree", name: "AnimationTree" });
    const tree = JSON.parse(
      await callAndExpectSuccess("setup_animation_state_machine", {
        node_path: "AnimationTree",
        animation_player: "AnimationPlayer",
        states: [
          { name: "Idle", animation: "idle" },
          { name: "Bounce", animation: "bounce" },
        ],
        start_state: "Idle",
        transitions: [
          { from: "Idle", to: "Bounce", condition: "jumping" },
          { from: "Bounce", to: "Idle", switch_mode: "at_end" },
        ],
      }),
    );
    expect(tree.states).toContain("Idle (AnimationNodeAnimation) plays idle");
    expect(tree.transitions.join("\n")).toContain(
      "Idle -> Bounce (immediate, advance auto, condition jumping)",
    );
    expect(tree.transitions.join("\n")).toContain("Start -> Idle");
    expect(Object.keys(tree.parameters)).toContain("parameters/conditions/jumping");
    const listed = JSON.parse(await callAndExpectSuccess("list_animations"));
    expect(listed.players[0].animations.join("\n")).toContain("bounce (1.0 s, loop linear, 2 tracks)");
  });
});

describe("tilemap", () => {
  test("create_tileset makes tiles from a tile sheet and skips empty cells", async () => {
    if (!editor) return;
    // A 48x16 sheet: two colored tiles and one fully transparent tile.
    await callAndExpectSuccess("execute_editor_script", {
      code: [
        "var image := Image.create(48, 16, false, Image.FORMAT_RGBA8)",
        "image.fill_rect(Rect2i(0, 0, 16, 16), Color.RED)",
        "image.fill_rect(Rect2i(16, 0, 16, 16), Color.BLUE)",
        'ResourceSaver.save(ImageTexture.create_from_image(image), "res://tiles.res")',
      ].join("\n"),
    });
    await callAndExpectSuccess("add_node", { type: "TileMapLayer", name: "Ground" });
    const tileset = JSON.parse(
      await callAndExpectSuccess("create_tileset", {
        texture: "res://tiles.res",
        tile_size: [16, 16],
        collision: true,
        path: "res://tiles/world.tres",
        assign_to: "Ground",
      }),
    );
    expect(tileset.grid_size).toEqual([3, 1]);
    expect(tileset.tiles).toBeGreaterThanOrEqual(2);
    const information = JSON.parse(await callAndExpectSuccess("get_tilemap_info", { node_path: "Ground" }));
    expect(information.physics_layers).toBe(1);
    expect(information.sources[0].tiles).toContain("0,0");
  });

  test("set_tiles places rows and single tiles that get_tiles draws as a grid", async () => {
    if (!editor) return;
    const placed = JSON.parse(
      await callAndExpectSuccess("set_tiles", {
        node_path: "Ground",
        rectangles: [{ from: [0, 1], to: [4, 1], atlas: [0, 0] }],
        cells: [{ cell: [2, 0], atlas: [1, 0] }],
      }),
    );
    expect(placed.used_cells).toBe(6);
    const tiles = JSON.parse(await callAndExpectSuccess("get_tiles", { node_path: "Ground" }));
    expect(tiles.grid).toBe("..A..\nBBBBB");
    expect(tiles.legend).toEqual({ A: "source 0 atlas 1,0", B: "source 0 atlas 0,0" });
    const missingTile = await editor.callTool("set_tiles", {
      node_path: "Ground",
      cells: [{ cell: [0, 0], atlas: [9, 9] }],
    });
    expect(missingTile.isError).toBe(true);
    expect(missingTile.text).toContain("TILE_NOT_FOUND");
  });

  test("paint_terrain really paints: Godot picks edge and corner tiles from the neighbours", async () => {
    if (!editor) return;
    // A TileSet with one "sides" terrain called grass and all 16 combinations of
    // "which of my four sides touch grass". The tile at atlas (x, y) has the mask x + 4 * y,
    // where bit 0 is the right side, bit 1 the bottom, bit 2 the left and bit 3 the top.
    await callAndExpectSuccess("execute_editor_script", {
      code: [
        "var image := Image.create(64, 64, false, Image.FORMAT_RGBA8)",
        "image.fill(Color.GREEN)",
        'ResourceSaver.save(ImageTexture.create_from_image(image), "res://terrain_tiles.res")',
        "var tile_set := TileSet.new()",
        "tile_set.tile_size = Vector2i(16, 16)",
        "tile_set.add_terrain_set()",
        "tile_set.set_terrain_set_mode(0, TileSet.TERRAIN_MODE_MATCH_SIDES)",
        "tile_set.add_terrain(0)",
        'tile_set.set_terrain_name(0, 0, "grass")',
        "var atlas := TileSetAtlasSource.new()",
        'atlas.texture = load("res://terrain_tiles.res")',
        "atlas.texture_region_size = Vector2i(16, 16)",
        "tile_set.add_source(atlas, 0)",
        "var sides := [TileSet.CELL_NEIGHBOR_RIGHT_SIDE, TileSet.CELL_NEIGHBOR_BOTTOM_SIDE, TileSet.CELL_NEIGHBOR_LEFT_SIDE, TileSet.CELL_NEIGHBOR_TOP_SIDE]",
        "for mask in 16:",
        "\tvar coordinates := Vector2i(mask & 3, mask >> 2)",
        "\tatlas.create_tile(coordinates)",
        "\tvar tile_data := atlas.get_tile_data(coordinates, 0)",
        "\ttile_data.terrain_set = 0",
        "\ttile_data.terrain = 0",
        "\tfor side_index in 4:",
        "\t\tif mask & (1 << side_index) != 0:",
        "\t\t\ttile_data.set_terrain_peering_bit(sides[side_index], 0)",
        'ResourceSaver.save(tile_set, "res://tiles/terrain.tres")',
      ].join("\n"),
    });
    await callAndExpectSuccess("add_node", { type: "TileMapLayer", name: "Hills" });
    await callAndExpectSuccess("set_properties", {
      node_path: "Hills",
      properties: { tile_set: "res://tiles/terrain.tres" },
    });
    const information = JSON.parse(await callAndExpectSuccess("get_tilemap_info", { node_path: "Hills" }));
    expect(information.terrain_sets[0].terrains).toEqual(["0: grass"]);

    const painted = JSON.parse(
      await callAndExpectSuccess("paint_terrain", {
        node_path: "Hills",
        terrain: "grass",
        rectangle: { from: [0, 0], to: [2, 2] },
      }),
    );
    expect(painted.painted).toBe(9);
    expect(painted.used_cells).toBe(9);

    const tiles = JSON.parse(await callAndExpectSuccess("get_tiles", { node_path: "Hills" }));
    const legend = tiles.legend as Record<string, string>;
    const rows = (tiles.grid as string).split("\n");
    const atlasAt = (row: number, column: number) => legend[rows[row]?.charAt(column) ?? ""];
    // Nine different tiles: every cell of a 3x3 block has a different set of grass neighbours.
    expect(Object.keys(legend).length).toBe(9);
    expect(atlasAt(0, 0)).toBe("source 0 atlas 3,0"); // right and bottom
    expect(atlasAt(0, 2)).toBe("source 0 atlas 2,1"); // bottom and left
    expect(atlasAt(2, 0)).toBe("source 0 atlas 1,2"); // right and top
    expect(atlasAt(2, 2)).toBe("source 0 atlas 0,3"); // left and top
    expect(atlasAt(1, 1)).toBe("source 0 atlas 3,3"); // all four sides
  });
});

describe("ui", () => {
  test("build_ui creates a whole menu in one call", async () => {
    if (!editor) return;
    await callAndExpectSuccess("add_node", { type: "CanvasLayer", name: "HUD" });
    const built = JSON.parse(
      await callAndExpectSuccess("build_ui", {
        parent_path: "HUD",
        nodes: [
          {
            type: "MarginContainer",
            name: "Menu",
            layout_preset: "full_rect",
            children: [
              {
                type: "VBoxContainer",
                name: "Items",
                children: [
                  {
                    type: "Label",
                    name: "Title",
                    properties: { text: "My Game" },
                    theme_overrides: { font_sizes: { font_size: 40 } },
                  },
                  { type: "Button", name: "Play", properties: { text: "Play" } },
                ],
              },
            ],
          },
        ],
      }),
    );
    expect(built.created).toContain("HUD/Menu/Items/Play (Button)");
    const layout = JSON.parse(await callAndExpectSuccess("get_ui_layout", { node_path: "HUD" }));
    const layoutText = layout.layout.join("\n");
    expect(layoutText).toContain("HUD/Menu (MarginContainer)");
    expect(layoutText).toContain("anchors=full_rect");
    expect(layoutText).toContain('text="Play"');
  });

  test("set_theme_overrides changes looks and lists valid item names on mistakes", async () => {
    if (!editor) return;
    const changed = JSON.parse(
      await callAndExpectSuccess("set_theme_overrides", {
        node_path: "HUD/Menu/Items/Title",
        colors: { font_color: "#ffcc00" },
      }),
    );
    expect(Object.keys(changed.changed)).toContain("theme_override_colors/font_color");
    const wrongItem = await editor.callTool("set_theme_overrides", {
      node_path: "HUD/Menu/Items/Title",
      colors: { text_color: "red" },
    });
    expect(wrongItem.isError).toBe(true);
    expect(wrongItem.text).toContain("font_color");
  });
});

describe("shader", () => {
  test("write_shader creates a shader, puts it on a node, and its uniforms can be set", async () => {
    if (!editor) return;
    const written = JSON.parse(
      await callAndExpectSuccess("write_shader", {
        path: "res://shaders/tint.gdshader",
        template: "canvas_item",
        assign_to: { node_path: "Player/Sprite2D" },
      }),
    );
    expect(written.uniforms).toContain("vec4 tint : source_color = vec4(1.0)");
    expect(written.assigned_to).toBe("Player/Sprite2D.material");
    await callAndExpectSuccess("set_shader_parameters", {
      node_path: "Player/Sprite2D",
      parameters: { tint: "#ff0000" },
    });
    const information = JSON.parse(
      await callAndExpectSuccess("get_shader_info", { node_path: "Player/Sprite2D" }),
    );
    expect(information.shader_type).toBe("canvas_item");
    expect(information.material_values.tint).toBe("Color(1, 0, 0, 1)");
    const unknownUniform = await editor.callTool("set_shader_parameters", {
      node_path: "Player/Sprite2D",
      parameters: { glow: 1 },
    });
    expect(unknownUniform.text).toContain("tint");
  });
});

describe("audio and import options", () => {
  test("edit_audio_buses adds buses and effects", async () => {
    if (!editor) return;
    const buses = JSON.parse(
      await callAndExpectSuccess("edit_audio_buses", {
        operations: [
          { action: "add", bus: "Music", volume_db: -6 },
          { action: "add_effect", bus: "Music", effect: "AudioEffectReverb", properties: { wet: 0.3 } },
        ],
      }),
    );
    const musicBus = buses.buses.find((bus: { name: string }) => bus.name === "Music");
    expect(musicBus.volume_db).toBe(-6);
    expect(musicBus.effects).toEqual(["0: AudioEffectReverb"]);
    expect(buses.layout_file).toBe("res://default_bus_layout.tres");
  });

  test("get_audio_file_info describes a sound", async () => {
    if (!editor) return;
    await callAndExpectSuccess("execute_editor_script", {
      code: [
        "var sound := AudioStreamWAV.new()",
        "sound.mix_rate = 22050",
        "sound.data = PackedByteArray()",
        "sound.data.resize(22050)",
        'ResourceSaver.save(sound, "res://beep.tres")',
      ].join("\n"),
    });
    const information = JSON.parse(
      await callAndExpectSuccess("get_audio_file_info", { path: "res://beep.tres" }),
    );
    expect(information.class).toBe("AudioStreamWAV");
    expect(information.mix_rate).toBe(22050);
  });

  test("reimport_files imports new images in a folder the editor has not scanned yet", async () => {
    if (!editor) return;
    await callAndExpectSuccess("execute_editor_script", {
      code: [
        'DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("res://new_art"))',
        "var image := Image.create(8, 8, false, Image.FORMAT_RGBA8)",
        "image.fill(Color.GREEN)",
        'image.save_png("res://new_art/green.png")',
      ].join("\n"),
    });
    const imported = JSON.parse(
      await callAndExpectSuccess("reimport_files", { paths: ["res://new_art/green.png"] }),
    );
    expect(imported.imported["res://new_art/green.png"]).toBe("CompressedTexture2D");
  });

  test("set_import_options changes how an image is imported", async () => {
    if (!editor) return;
    const options = JSON.parse(
      await callAndExpectSuccess("get_import_options", { path: "res://new_art/green.png" }),
    );
    expect(options.importer).toBe("texture");
    expect(options.options["mipmaps/generate"]).toBe(false);
    const changed = JSON.parse(
      await callAndExpectSuccess("set_import_options", {
        path: "res://new_art/green.png",
        options: { "mipmaps/generate": true },
      }),
    );
    expect(changed.changed["mipmaps/generate"]).toBe(true);
  });
});

describe("export", () => {
  test("add_export_preset and list_export_presets manage presets", async () => {
    if (!editor) return;
    await callAndExpectSuccess("add_export_preset", {
      platform: "Linux",
      export_path: "build/linux/game.x86_64",
    });
    const presets = JSON.parse(await callAndExpectSuccess("list_export_presets"));
    expect(presets.presets).toEqual([
      { name: "Linux", platform: "Linux", export_path: "build/linux/game.x86_64", runnable: true },
    ]);
    expect(typeof presets.export_templates.installed).toBe("boolean");
  });

  test("export_project builds a pack in a separate Godot process", async () => {
    if (!editor) return;
    // The chat is kept in .godot/godot_wingman/chat.json and must stay out of the game.
    await editor.requestEditor("send_chat_message_as_person", { to: -1, text: "chat-marker-48151623" });
    await editor.callTool("get_editor_state");
    // Checkpoints must stay out too, also when the person exports every .json and .bin file.
    await callAndExpectSuccess("save_checkpoint", { name: "checkpoint-marker-2342" });
    const presetsFile = join(editor.projectPath, "export_presets.cfg");
    const presetsText = await Bun.file(presetsFile).text();
    expect(presetsText).toContain('include_filter=""');
    await Bun.write(presetsFile, presetsText.replace('include_filter=""', 'include_filter="*.json, *.bin"'));
    await Bun.write(join(editor.projectPath, "included.json"), "{}");
    const report = JSON.parse(
      await callAndExpectSuccess("export_project", {
        preset: "Linux",
        mode: "pack",
        output_path: "build/game.pck",
      }),
    );
    expect(report.exit_code).toBe(0);
    expect(report.output_size_bytes).toBeGreaterThan(0);
    // The export loads the addon too, but must not start a second AI bridge.
    expect(report.log_tail.join("\n")).not.toContain("ready for AI connections");
    // Nothing of the addon may end up in the game: no file, no autoload, no plugin code.
    const packText = new TextDecoder("latin1").decode(
      await Bun.file(join(editor.projectPath, "build", "game.pck")).arrayBuffer(),
    );
    expect(packText).toContain("main.tscn");
    // Only the editor_plugins setting may name the addon; games ignore editor plugins.
    expect(packText).not.toMatch(/godot_wingman\/[\w/]+\.(gd|gdc|remap|tscn|tres)\b/);
    expect(packText).not.toContain("GodotWingmanGameBridge");
    expect(packText).not.toContain("chat-marker-48151623");
    expect(packText).not.toContain("chat.json");
    expect(packText).toContain("included.json");
    expect(packText).not.toContain("checkpoint-marker-2342");
    expect(packText).not.toContain(".wingman");
  }, 180_000);

  test("export_project explains missing export templates", async () => {
    if (!editor) return;
    const presets = JSON.parse(await callAndExpectSuccess("list_export_presets"));
    if (presets.export_templates.installed) return;
    const outcome = await editor.callTool("export_project", {
      preset: "Linux",
      output_path: "build/linux/game.x86_64",
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("export templates");
  });
});

describe("3d", () => {
  test("add_mesh adds a box inside a static body with a matching shape", async () => {
    if (!editor) return;
    await callAndExpectSuccess("create_scene", {
      path: "res://world.tscn",
      root_type: "Node3D",
      root_name: "World",
    });
    const added = JSON.parse(
      await callAndExpectSuccess("add_mesh", {
        shape: "box",
        name: "Floor",
        size: [10, 1, 4],
        position: [0, -0.5, 0],
        color: "#3a7d44",
        body: "static",
      }),
    );
    expect(added.class).toBe("StaticBody3D");
    expect(added.children[1]).toContain("BoxShape3D size (10.0, 1.0, 4.0)");
    const bounds = JSON.parse(await callAndExpectSuccess("get_bounds", { node_path: "Floor" }));
    expect(bounds.size).toEqual([10, 1, 4]);
    expect(bounds.min).toEqual([-5, -1, -2]);
  });

  test("generate_collision makes shapes from meshes", async () => {
    if (!editor) return;
    await callAndExpectSuccess("add_mesh", { shape: "sphere", name: "Rock", position: [2, 0.5, 0] });
    const collision = JSON.parse(
      await callAndExpectSuccess("generate_collision", { node_path: "Rock", shape: "convex" }),
    );
    expect(collision.shapes).toHaveLength(1);
    expect(collision.body).toBe("Rock/StaticBody");
  });

  test("look_at aims a camera and setup_environment adds sky and sun", async () => {
    if (!editor) return;
    await callAndExpectSuccess("add_node", { type: "Camera3D", name: "Camera3D" });
    const aimed = JSON.parse(
      await callAndExpectSuccess("look_at", {
        node_path: "Camera3D",
        position: [0, 5, 5],
        target: [0, 0, 0],
      }),
    );
    expect(aimed.rotation_degrees[0]).toBeCloseTo(-45, 1);
    expect(aimed.distance_to_target).toBeCloseTo(7.071, 2);
    const environment = JSON.parse(await callAndExpectSuccess("setup_environment", { preset: "sunset" }));
    expect(environment.world_environment).toBe("added WorldEnvironment");
    expect(environment.sun).toBe("added Sun (DirectionalLight3D)");
    const again = JSON.parse(await callAndExpectSuccess("setup_environment", { preset: "night" }));
    expect(again.sun).toBe("updated Sun");
  });

  test("add_particles adds a ready-made effect that follows the parent's dimension", async () => {
    if (!editor) return;
    const fire = JSON.parse(
      await callAndExpectSuccess("add_particles", { effect: "fire", name: "Campfire", position: [1, 0, 2] }),
    );
    expect(fire.class).toBe("GPUParticles3D");
    expect(fire.effect).toBe("fire");
    const explosion = JSON.parse(
      await callAndExpectSuccess("add_particles", { effect: "explosion", name: "Boom", color: "#44aaff" }),
    );
    expect(explosion.class).toBe("GPUParticles3D");
    const explosionProperties = await callAndExpectSuccess("get_properties", {
      node_path: "Boom",
      names: ["amount", "one_shot", "process_material", "draw_pass_1"],
    });
    expect(explosionProperties).toContain("one_shot: bool = true");
    expect(explosionProperties).toContain("amount: int");
    expect(explosionProperties).toContain("process_material: ParticleProcessMaterial,ShaderMaterial = ");
    expect(explosionProperties).toContain("draw_pass_1: Mesh = ");
    const flat = JSON.parse(
      await callAndExpectSuccess("add_particles", { effect: "snow", dimension: "2d", name: "Flakes" }),
    );
    expect(flat.class).toBe("GPUParticles2D");
    expect(flat.warning).toContain("3D node");
    const unknown = await editor.callTool("add_particles", { effect: "lasers" });
    expect(unknown.isError).toBe(true);
  });

  test("bake_navigation bakes a region from the floor under it", async () => {
    if (!editor) return;
    await callAndExpectSuccess("add_node", { type: "NavigationRegion3D", name: "NavigationRegion3D" });
    await callAndExpectSuccess("add_mesh", {
      parent_path: "NavigationRegion3D",
      shape: "plane",
      name: "NavFloor",
      size: [10, 0.1, 10],
    });
    const baked = JSON.parse(
      await callAndExpectSuccess("bake_navigation", { node_path: "NavigationRegion3D" }),
    );
    expect(baked.kind).toBe("3d");
    expect(baked.created_resource).toBe(true);
    expect(baked.polygons).toBeGreaterThan(0);
    const notARegion = await editor.callTool("bake_navigation", { node_path: "Floor" });
    expect(notARegion.isError).toBe(true);
    expect(notARegion.text).toContain("NavigationRegion3D");
  });

  test("bake_navigation bakes a 2D region from an outline", async () => {
    if (!editor) return;
    await callAndExpectSuccess("create_scene", {
      path: "res://nav2d.tscn",
      root_type: "Node2D",
      root_name: "Level",
    });
    await callAndExpectSuccess("add_node", { type: "NavigationRegion2D", name: "Walkable" });
    const baked = JSON.parse(
      await callAndExpectSuccess("bake_navigation", {
        node_path: "Walkable",
        outline: [
          [0, 0],
          [400, 0],
          [400, 300],
          [0, 300],
        ],
      }),
    );
    expect(baked.kind).toBe("2d");
    expect(baked.polygons).toBeGreaterThan(0);
    const particles = JSON.parse(
      await callAndExpectSuccess("add_particles", { effect: "sparks", position: [50, 60] }),
    );
    expect(particles.class).toBe("GPUParticles2D");
  });

  test("setup_camera adds a follow camera in 2D and a third-person rig in 3D", async () => {
    if (!editor) return;
    // The 2D scene from the test before is still open.
    await callAndExpectSuccess("add_node", { type: "Node2D", name: "Hero" });
    const follow = JSON.parse(
      await callAndExpectSuccess("setup_camera", {
        parent_path: "Hero",
        preset: "follow",
        zoom: 2,
        limits: [0, 0, 2000, 1200],
      }),
    );
    expect(follow.class).toBe("Camera2D");
    const camera = await callAndExpectSuccess("get_properties", {
      node_path: "Hero/Camera",
      names: ["zoom", "limit_right", "position_smoothing_enabled"],
    });
    expect(camera).toContain("limit_right: int");
    expect(camera).toContain("position_smoothing_enabled: bool = true");
    const wrong = await editor.callTool("setup_camera", { parent_path: "Hero", preset: "top_down" });
    expect(wrong.isError).toBe(true);
    expect(wrong.text).toContain("3D");

    await callAndExpectSuccess("create_scene", {
      path: "res://world3.tscn",
      root_type: "Node3D",
      root_name: "W3",
    });
    await callAndExpectSuccess("add_node", { type: "Node3D", name: "Runner" });
    const rig = JSON.parse(
      await callAndExpectSuccess("setup_camera", {
        parent_path: "Runner",
        preset: "third_person",
        distance: 6,
      }),
    );
    expect(rig.class).toBe("Camera3D");
    expect(rig.added).toBe("Runner/CameraArm/Camera");
    const top = JSON.parse(
      await callAndExpectSuccess("setup_camera", { preset: "top_down", name: "MapCamera", distance: 12 }),
    );
    expect(top.added).toBe("MapCamera");
  });

  test("add_gridmap builds a level from items and filled boxes of cells", async () => {
    if (!editor) return;
    const built = JSON.parse(
      await callAndExpectSuccess("add_gridmap", {
        name: "Level",
        cell_size: [2, 2, 2],
        items: [
          { name: "Floor", color: "#6b8e5a" },
          { name: "Wall", color: "#9a9a9a" },
        ],
        fills: [
          { from: [0, 0, 0], to: [4, 0, 4], item: 0 },
          { from: [0, 1, 0], to: [4, 1, 0], item: 1 },
        ],
        cells: [{ position: [2, 1, 2], item: 1, orientation: 10 }],
      }),
    );
    expect(built.items).toEqual(["Floor", "Wall"]);
    expect(built.used_cells).toBe(25 + 5 + 1);
    const badItem = await editor.callTool("add_gridmap", {
      fills: [{ from: [0, 0, 0], to: [1, 0, 0], item: 3 }],
    });
    expect(badItem.isError).toBe(true);
    expect(badItem.text).toContain("Item 3 does not exist");
    const tooMany = await editor.callTool("add_gridmap", {
      fills: [{ from: [0, 0, 0], to: [200, 0, 200], item: 0 }],
    });
    expect(tooMany.isError).toBe(true);
    expect(tooMany.text).toContain("More than 20000 cells");
  });
});
