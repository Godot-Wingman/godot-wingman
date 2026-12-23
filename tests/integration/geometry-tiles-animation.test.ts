import { beforeAll, describe, expect, test } from "bun:test";
import { useTestProject } from "../helpers/test-project.ts";

describe("Transforms and tiles", () => {
  const { json, ok, runInEditor, editor } = useTestProject();
  test("look_at faces the target under nonuniform scale", async () => {
    await ok("add_node", { type: "Node3D", name: "Aim", properties: { scale: [3, 1, 1] } });
    await ok("look_at", { node_path: "Aim", target: [1, 0, -1] });
    const result = await runInEditor(`var n=node("Aim")
return [rad_to_deg((-n.global_basis.z).angle_to(Vector3(1,0,-1))),n.scale]`);
    expect(result[0]).toBeLessThan(0.01);
  });
  test("add_mesh collision covers a tall sphere", async () => {
    await ok("add_mesh", { name: "Ball", shape: "sphere", size: [2, 6, 2], body: "static" });
    const heights = await runInEditor(
      'return [node("Ball/Mesh").mesh.get_aabb().size.y, node("Ball/Collision").shape.get_debug_mesh().get_aabb().size.y]',
    );
    expect(heights[1]).toBeCloseTo(heights[0], 1);
  });
  beforeAll(async () => {
    await runInEditor(`var image=Image.create(16*80,16,false,Image.FORMAT_RGBA8)
image.fill(Color.RED)
return ResourceSaver.save(ImageTexture.create_from_image(image),"res://tiles.res")`);
    await ok("add_node", { type: "TileMapLayer", name: "Ground" });
    await ok("create_tileset", { texture: "res://tiles.res", tile_size: [16, 16], assign_to: "Ground" });
  });
  test("get_tiles distinguishes 80 different tiles", async () => {
    const cells = Array.from({ length: 80 }, (_, column) => ({ cell: [column, 0], atlas: [column, 0] }));
    await ok("set_tiles", { node_path: "Ground", cells });
    const outcome = await json("get_tiles", { node_path: "Ground" });
    expect((await json("get_tiles", { node_path: "Ground", as_list: true })).list).toHaveLength(80);
    if (outcome.grid) expect(new Set(outcome.grid).size).toBe(80);
    else expect(outcome.list).toHaveLength(80);
  });
  test("set_tiles avoids wrapping 32768 onto an existing tile", async () => {
    const node_path = "Ground";
    await ok("set_tiles", { node_path, cells: [{ cell: [-32768, 0], atlas: [2, 0] }] });
    const outcome = await editor().callTool("set_tiles", {
      node_path,
      cells: [{ cell: [32768, 0], atlas: [1, 0] }],
    });
    expect(outcome.text).toContain("CELL_OUT_OF_RANGE");
  });
  test("set_tiles rejects nonexistent alternative", async () => {
    const outcome = await editor().callTool("set_tiles", {
      node_path: "Ground",
      cells: [{ cell: [0, 0], atlas: [0, 0], alternative: 7 }],
    });
    expect(outcome.text).toContain("ALTERNATIVE_NOT_FOUND");
  });
  test("paint_terrain never counts an empty cell as painted", async () => {
    await runInEditor(`var ts=node("Ground").tile_set
ts.add_terrain_set()
ts.add_terrain(0)
ts.set_terrain_name(0,0,"Road")`);
    const outcome = await editor().callTool("paint_terrain", {
      node_path: "Ground",
      terrain: "Road",
      cells: [[1, 2]],
    });
    expect(outcome.text).toContain("NO_TERRAIN_TILES");
  });
});

describe("Physics and bounds", () => {
  const { json, ok, runInEditor, editor } = useTestProject();
  test("setup_camera activates the new 2D camera at runtime", async () => {
    await ok("add_node", { type: "Camera2D", name: "Old", index: 0 });
    await ok("setup_camera", { parent_path: "Player", name: "Follow", preset: "follow" });
    await ok("save_scene");
    await ok("run_game");
    try {
      expect(
        (await json("execute_game_script", { code: "return str(root.get_camera_2d().name)" })).result,
      ).toBe("Follow");
    } finally {
      await editor().callTool("stop_game");
    }
  }, 15000);
  test("get_bounds accounts for Polygon2D offset", async () => {
    await ok("add_node", {
      type: "Polygon2D",
      name: "Poly",
      properties: {
        polygon: [
          [0, 0],
          [10, 0],
          [0, 10],
        ],
        offset: [120, 40],
      },
    });
    await runInEditor('return node("Poly").offset');
    expect((await json("get_bounds", { node_path: "Poly" })).min).toEqual([120, 40]);
  });
  test("get_bounds includes isometric cell centers", async () => {
    await ok("add_node", { type: "TileMapLayer", name: "Iso" });
    const centers = await runInEditor(`var l=node("Iso")
var ts=TileSet.new()
ts.tile_size=Vector2i(32,16)
ts.tile_shape=TileSet.TILE_SHAPE_ISOMETRIC
ts.tile_layout=TileSet.TILE_LAYOUT_DIAMOND_DOWN
var src=TileSetAtlasSource.new()
src.texture_region_size=ts.tile_size
src.texture=ImageTexture.create_from_image(Image.create(32,16,false,Image.FORMAT_RGBA8))
ts.add_source(src,0)
src.create_tile(Vector2i.ZERO)
l.tile_set=ts
l.set_cell(Vector2i.ZERO,0,Vector2i.ZERO)
l.set_cell(Vector2i(0,4),0,Vector2i.ZERO)
return [l.map_to_local(Vector2i.ZERO).x,l.map_to_local(Vector2i(0,4)).x]`);
    const outcome = await json("get_bounds", { node_path: "Iso" });
    expect(outcome.min[0]).toBeLessThanOrEqual(Math.min(...centers));
    expect(outcome.max[0]).toBeGreaterThanOrEqual(Math.max(...centers));
  });
  test("generate_collision rejects trimesh on existing moving body", async () => {
    await ok("create_scene", { path: "res://world.tscn", root_type: "Node3D" });
    await ok("add_node", { type: "RigidBody3D", name: "Mover" });
    await ok("add_mesh", { name: "Box", shape: "box", parent_path: "Mover" });
    const outcome = await editor().callTool("generate_collision", {
      node_path: "Mover",
      body: "none",
      shape: "trimesh",
    });
    if (!outcome.isError)
      expect(await runInEditor('return node("Mover").get_child(1).shape is ConcavePolygonShape3D')).toBe(
        false,
      );
  });
  test("generate_collision refuses a falling body inside the model it should move", async () => {
    await ok("create_scene", { path: "res://fall.tscn", root_type: "Node3D" });
    await ok("add_mesh", { name: "Crate", shape: "box", position: [10, 10, 0] });
    const outcome = await editor().callTool("generate_collision", {
      node_path: "Crate",
      body: "rigid",
      name: "Physics",
      shape: "convex",
    });
    expect(outcome.text).toContain("MOVING_BODY_MUST_BE_PARENT");
  });
});

describe("Animation", () => {
  const { json, ok, runInEditor, undo, editor } = useTestProject();
  const player = { node_path: "AP" };
  beforeAll(async () => {
    await ok("add_node", { type: "Node3D", name: "Cube" });
    await ok("add_node", { type: "AnimationPlayer", name: "AP" });
    await ok("create_animation", { ...player, animation: "idle", autoplay: true });
    await ok("create_animation", { ...player, animation: "run" });
    await ok("add_node", { type: "AnimationTree", name: "AT" });
    await ok("setup_animation_state_machine", {
      node_path: "AT",
      animation_player: "AP",
      states: [
        { name: "Idle", animation: "idle" },
        { name: "Run", animation: "run" },
      ],
      start_state: "Idle",
      transitions: [{ from: "Idle", to: "Run", condition: "fast" }],
    });
  });
  test("get_animation_tree reports state and transition", async () => {
    const outcome = await json("get_animation_tree", { node_path: "AT" });
    expect(outcome.states).toContain("Idle (AnimationNodeAnimation) plays idle");
    expect(outcome.transitions.join(" ")).toContain("condition fast");
  });
  test("delete_animation undo restores autoplay, blend and next animation", async () => {
    await runInEditor(`var p=node("AP")
p.set_blend_time("run","idle",0.5)
p.animation_set_next("run","idle")
p.autoplay="idle"`);
    const read =
      'var p=node("AP")\nreturn [p.autoplay,p.get_blend_time("run","idle"),p.animation_get_next("run")]';
    expect(await runInEditor(read)).toEqual(["idle", 0.5, "idle"]);
    await ok("delete_animation", { ...player, animation: "idle" });
    expect(await runInEditor('return node("AP").has_animation("idle")')).toBe(false);
    await undo();
    expect(await runInEditor(read)).toEqual(["idle", 0.5, "idle"]);
  });
  test("edit_animation keeps autoplay", async () => {
    await runInEditor('node("AP").autoplay="idle"');
    await ok("edit_animation", { ...player, animation: "idle", length: 2 });
    expect(await runInEditor('return node("AP").autoplay')).toBe("idle");
  });
  test("create_animation never silently truncates a nested library name", async () => {
    await ok("create_animation", { ...player, animation: "hero/run", length: 7 });
    const outcome = await editor().callTool("create_animation", { ...player, animation: "hero/run/fast" });
    expect(outcome.text).toContain("INVALID_NAME");
  });
  test("create_animation preserves easing of 3D position key", async () => {
    const track = {
      path: "Cube",
      type: "position_3d",
      keys: [
        { time: 0, value: [0, 0, 0], transition: 2 },
        { time: 1, value: [10, 0, 0] },
      ],
    };
    await ok("create_animation", { ...player, animation: "slide", tracks: [track] });
    expect(await runInEditor('return node("AP").get_animation("slide").track_get_key_transition(0,0)')).toBe(
      2,
    );
  });
  test("delete_animation undo restores external library on save", async () => {
    await runInEditor(`var lib=AnimationLibrary.new()
lib.add_animation("walk",Animation.new())
ResourceSaver.save(lib,"res://moves.tres")
node("AP").add_animation_library("moves",load("res://moves.tres"))`);
    await ok("save_scene");
    await ok("delete_animation", { ...player, animation: "moves/walk" });
    await undo();
    expect(await runInEditor('return node("AP").has_animation("moves/walk")')).toBe(true);
    await ok("save_scene");
    expect(
      await runInEditor(
        'return ResourceLoader.load("res://moves.tres","",ResourceLoader.CACHE_MODE_IGNORE).has_animation("walk")',
      ),
    ).toBe(true);
  });

  test("delete_animation persists on an instanced player", async () => {
    expect(
      await runInEditor(`var unit=Node2D.new()
unit.name="Unit"
var ap=AnimationPlayer.new()
ap.name="Player"
unit.add_child(ap)
ap.owner=unit
var lib=AnimationLibrary.new()
lib.add_animation("intro",Animation.new())
ap.add_animation_library("",lib)
var pack=PackedScene.new()
pack.pack(unit)
unit.free()
return ResourceSaver.save(pack,"res://unit.tscn")`),
    ).toBe(0);
    await ok("add_node", { type: "res://unit.tscn", name: "Unit" });
    await ok("save_scene");
    const outcome = await editor().callTool("delete_animation", {
      node_path: "Unit/Player",
      animation: "intro",
    });
    expect(outcome.text).toContain("NOT_SAVED_HERE");
  });
  test("get_animation_tree exposes blend nodes and mix value", async () => {
    await runInEditor(`var blend=AnimationNodeBlendTree.new()
blend.add_node("Mix",AnimationNodeBlend2.new())
var t=node("AT")
t.tree_root=blend
t.set("parameters/Mix/blend_amount",0.75)`);
    const result = await json("get_animation_tree", { node_path: "AT" });
    expect(result.nodes).toContain("Mix");
    expect(result.parameters["parameters/Mix/blend_amount"]).toBe(0.75);
  });
  test("create_animation avoids clearing other autoplay when autoplay is false", async () => {
    await runInEditor('node("AP").autoplay="idle"');
    await ok("create_animation", { ...player, animation: "jump", autoplay: false });
    expect(await runInEditor('return node("AP").autoplay')).toBe("idle");
  });
  test("preview_animation on 3D rotation returns actual quarter turn", async () => {
    await ok("create_animation", {
      ...player,
      animation: "turn",
      tracks: [
        {
          type: "rotation_3d",
          path: "Cube",
          keys: [
            { time: 0, value: [0, 0, 0] },
            { time: 1, value: [0, 90, 0] },
          ],
        },
      ],
    });
    await ok("preview_animation", { ...player, animation: "turn", time: 0.5 });
    expect(await runInEditor('return node("Cube").rotation_degrees.y')).toBeCloseTo(45, 1);
  });
});
