/**
 * The "3d" toolset: primitive meshes with materials and collision, sky and sun,
 * collision for imported models, measuring nodes (also in 2D) and aiming 3D nodes.
 */
import { z } from "zod";
import { defineEditorTool } from "../../mcp/tool-definition.ts";
import { nodePathField } from "../shared-schemas.ts";

const vector3Field = z.array(z.number()).length(3);
const bodyField = z.enum(["none", "static", "rigid", "character", "area", "animatable"]);

export const addMeshTool = defineEditorTool({
  name: "add_mesh",
  title: "Add 3D mesh",
  description:
    'Adds a primitive 3D mesh (box, sphere, capsule, cylinder, plane, prism, torus, quad) with a color or material, optionally inside a physics body with a matching collision shape, in one undo step. Example (a floor): {"shape": "box", "name": "Floor", "size": [20, 0.5, 20], "position": [0, -0.25, 0], "color": "#4a7d3a", "body": "static"}. Sizes are meters [width, height, depth]. For model files (.glb, .gltf, .blend) use add_node with type "res://model.glb".',
  inputShape: {
    parent_path: nodePathField.optional().describe("Default: the scene root."),
    shape: z.enum(["box", "sphere", "capsule", "cylinder", "plane", "prism", "torus", "quad"]).optional(),
    name: z.string().optional(),
    size: vector3Field.optional().describe("[width, height, depth]. Default [1, 1, 1]."),
    color: z
      .string()
      .optional()
      .describe('Creates a StandardMaterial3D, e.g. "#cc3333" or "#ffffff80" (transparent).'),
    material: z
      .unknown()
      .optional()
      .describe('A material path "res://...", or {"type": "StandardMaterial3D", "properties": {...}}.'),
    mesh_properties: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Exact mesh properties, e.g. {"radial_segments": 16}.'),
    position: vector3Field.optional(),
    rotation_degrees: vector3Field.optional(),
    scale: vector3Field.optional(),
    body: bodyField
      .optional()
      .describe("Wrap the mesh in a physics body with a collision shape. Default none."),
  },
  access: "write",
  editorMethod: "add_mesh",
});

export const setupEnvironmentTool = defineEditorTool({
  name: "setup_environment",
  title: "Set up sky and sun",
  description:
    "Gives a 3D scene a sky, ambient light, tone mapping and a sun (DirectionalLight3D with shadows) from a preset: day, sunset, night or overcast. Existing WorldEnvironment and sun nodes are updated, not duplicated. Undoable.",
  inputShape: {
    preset: z.enum(["day", "sunset", "night", "overcast"]).optional(),
    sun: z.boolean().optional().describe("Add or update a sun. Default true."),
    shadows: z.boolean().optional(),
    sun_rotation_degrees: vector3Field.optional().describe("x is the height angle (-90 = noon)."),
    fog: z.boolean().optional(),
    glow: z.boolean().optional().describe("Default true."),
    ambient_occlusion: z.boolean().optional(),
    environment_properties: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Exact Environment properties, e.g. {"fog_density": 0.02}.'),
  },
  access: "write",
  editorMethod: "setup_environment",
});

export const generateCollisionTool = defineEditorTool({
  name: "generate_collision",
  title: "Generate collision from meshes",
  description:
    "Creates collision shapes from every mesh under a node (an imported model, a level), inside a new physics body child, so players can stand on it or bump into it. trimesh follows the exact surface (static only); convex wraps each mesh (works for moving bodies).",
  inputShape: {
    node_path: nodePathField,
    shape: z.enum(["trimesh", "convex", "simplified_convex"]).optional().describe("Default trimesh."),
    body: bodyField
      .optional()
      .describe('Default static. "none" adds the shapes to node_path itself, which must be a body.'),
    name: z.string().optional().describe("Name of the new body."),
  },
  access: "write",
  editorMethod: "generate_collision",
});

export const getBoundsTool = defineEditorTool({
  name: "get_bounds",
  title: "Measure node size",
  description:
    "The space a node and its children take, in global coordinates: a box in meters for 3D (min, max, size, center, bottom_center), a rectangle in pixels for 2D (sprites, controls, collision shapes, tiles). Use it to place things on the ground, scale imported models, or check that objects fit.",
  inputShape: { node_path: nodePathField.optional().describe("Default: the scene root.") },
  access: "read",
  editorMethod: "get_bounds",
});

export const lookAtTool = defineEditorTool({
  name: "look_at",
  title: "Aim a 3D node",
  description:
    'Turns a 3D node (camera, light, character...) so its front (-Z) faces a point or another node, optionally moving it first. Example: place the camera: {"node_path": "Camera3D", "position": [0, 6, 10], "target_node": "Player"}. Undoable.',
  inputShape: {
    node_path: nodePathField,
    target: vector3Field.optional().describe("A point [x, y, z]."),
    target_node: nodePathField.optional().describe("Or: a 3D node to face."),
    position: vector3Field.optional().describe("Move the node here first (global)."),
  },
  access: "write",
  editorMethod: "look_at",
});

export const addParticlesTool = defineEditorTool({
  name: "add_particles",
  title: "Add particle effect",
  description:
    'Adds a ready-made particle effect (fire, smoke, sparks, rain, snow, dust, explosion) as GPUParticles3D or GPUParticles2D, with its material, in one undo step. Works in 3D scenes (meters) and 2D scenes (pixels). Example: {"effect": "fire", "name": "Campfire", "position": [0, 0, 0]}. Tune the result afterwards with set_properties.',
  inputShape: {
    effect: z
      .enum(["fire", "smoke", "sparks", "rain", "snow", "dust", "explosion"])
      .optional()
      .describe("Default fire."),
    parent_path: nodePathField.optional().describe("Default: the scene root."),
    dimension: z.enum(["2d", "3d"]).optional().describe("Default: 3d under a Node3D, otherwise 2d."),
    name: z.string().optional(),
    position: z.array(z.number()).min(2).max(3).optional().describe("[x, y] in 2D, [x, y, z] in 3D."),
    color: z.string().optional().describe('Overrides the effect color, e.g. "#44aaff".'),
    amount: z.number().int().min(1).max(10000).optional(),
    lifetime: z.number().positive().optional().describe("Seconds each particle lives."),
    one_shot: z.boolean().optional().describe("Play once instead of looping. Default: true for explosion."),
    emitting: z.boolean().optional().describe("Default true."),
  },
  access: "write",
  editorMethod: "add_particles",
});

export const bakeNavigationTool = defineEditorTool({
  name: "bake_navigation",
  title: "Bake navigation",
  description:
    'Bakes the walkable area of a NavigationRegion3D (from the meshes and collision under it) or NavigationRegion2D (from an "outline" you give, or tile maps and collision polygons under it), so characters can find paths. Creates the navigation resource when the region has none. Add the region with add_node first and put the floor under it. Example: {"node_path": "NavigationRegion3D", "agent_radius": 0.5}. The result lists polygons and vertices; zero polygons means nothing was found to walk on.',
  inputShape: {
    node_path: nodePathField,
    agent_radius: z.number().positive().optional().describe("Meters (3D) or pixels (2D)."),
    agent_height: z.number().positive().optional().describe("3D only."),
    cell_size: z.number().positive().optional().describe("3D only. Smaller is more exact and slower."),
    outline: z
      .array(z.array(z.number()).length(2))
      .optional()
      .describe("2D only, for a region without resource: the walkable outline as [[x, y], ...] in pixels."),
  },
  access: "write",
  editorMethod: "bake_navigation",
});

export const setupCameraTool = defineEditorTool({
  name: "setup_camera",
  title: "Set up a camera",
  description:
    'Adds a camera with a ready-made behavior under a node, and makes it the current camera, in one undo step. 2D: "follow" (smooth, follows its parent, e.g. the player) or "fixed". 3D: "third_person" (a spring arm behind the parent), "top_down" or "side_view". The parent decides the dimension. Example: {"parent_path": "Player", "preset": "follow", "zoom": 2, "limits": [0, 0, 2000, 1200]}.',
  inputShape: {
    parent_path: nodePathField
      .optional()
      .describe("Where the camera goes; a follow camera follows this node. Default: the scene root."),
    preset: z
      .enum(["follow", "fixed", "third_person", "top_down", "side_view"])
      .optional()
      .describe("Default: follow in 2D, third_person in 3D."),
    name: z.string().optional(),
    zoom: z.number().positive().optional().describe("2D only. 2 shows half as much."),
    smoothing: z.number().positive().optional().describe("2D follow only. Higher follows faster. Default 6."),
    limits: z
      .array(z.number())
      .length(4)
      .optional()
      .describe("2D only: [left, top, right, bottom] in pixels the camera may not leave."),
    distance: z.number().positive().optional().describe("3D: meters from the parent."),
    height: z.number().optional().describe("3D: meters above the parent (third_person, side_view)."),
    fov: z.number().min(1).max(179).optional().describe("3D field of view in degrees. Default 75."),
  },
  access: "write",
  editorMethod: "setup_camera",
});

export const addGridmapTool = defineEditorTool({
  name: "add_gridmap",
  title: "Add a GridMap",
  description:
    'Adds a GridMap (3D blocks on a grid) with a MeshLibrary made from colored primitive meshes, and fills cells in one undo step. Items are numbered from 0 in the order given. Example, a 10x10 floor and a wall: {"name": "Level", "cell_size": [2, 2, 2], "items": [{"name": "Floor", "color": "#6b8e5a"}, {"name": "Wall", "color": "#9a9a9a"}], "fills": [{"from": [0, 0, 0], "to": [9, 0, 9], "item": 0}, {"from": [0, 1, 0], "to": [9, 1, 0], "item": 1}]}. For your own models, make a MeshLibrary in Godot and set it with set_properties.',
  inputShape: {
    parent_path: nodePathField.optional().describe("Default: the scene root."),
    name: z.string().optional(),
    cell_size: vector3Field.optional().describe("Meters [x, y, z]. Default [2, 2, 2]."),
    position: vector3Field.optional(),
    items: z
      .array(
        z.strictObject({
          name: z.string().optional(),
          shape: z
            .enum(["box", "sphere", "capsule", "cylinder", "plane", "prism", "torus", "quad"])
            .optional(),
          color: z.string().optional(),
          collision: z
            .boolean()
            .optional()
            .describe("A box collision shape the size of a cell. Default true."),
        }),
      )
      .optional()
      .describe('Default: one grey box called "Block".'),
    fills: z
      .array(
        z.strictObject({
          from: z.array(z.number().int()).length(3),
          to: z.array(z.number().int()).length(3),
          item: z.number().int().min(0).optional(),
        }),
      )
      .optional()
      .describe("Boxes of cells to fill, in grid coordinates. At most 20000 cells per call."),
    cells: z
      .array(
        z.strictObject({
          position: z.array(z.number().int()).length(3),
          item: z.number().int().min(0).optional(),
          orientation: z.number().int().min(0).max(23).optional(),
        }),
      )
      .optional()
      .describe("Single cells."),
  },
  access: "write",
  editorMethod: "add_gridmap",
});

export const SPATIAL_TOOLS = [
  addMeshTool,
  setupEnvironmentTool,
  generateCollisionTool,
  getBoundsTool,
  lookAtTool,
  addParticlesTool,
  bakeNavigationTool,
  setupCameraTool,
  addGridmapTool,
];
