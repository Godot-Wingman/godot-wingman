import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Probe, startProbe } from "../helpers/disk-probe.ts";

let probe: Probe;
beforeAll(async () => {
  probe = (await startProbe(async (projectPath) => {
    await Bun.write(
      `${projectPath}/enemy.tscn`,
      `[gd_scene format=3]

[node name="Enemy" type="Node2D"]
scale = Vector2(2, 2)

[node name="Body" type="Sprite2D" parent="."]

[node name="Hand" type="Sprite2D" parent="."]
`,
    );
    await Bun.write(
      `${projectPath}/stats.gd`,
      "extends Node2D\n@export var health := 100\n@export var target: Label\n",
    );
  })) as Probe;
}, 240_000);
afterAll(async () => {
  await probe?.editor.stop();
}, 30_000);

let sceneNumber = 0;
async function freshScene(rootType = "Node2D"): Promise<string> {
  const path = `res://deneme sahnesi ${++sceneNumber}.tscn`;
  await probe.ok("create_scene", { path, root_type: rootType, root_name: "Kök" });
  return path;
}
async function add(type: string, name: string, more: Record<string, unknown> = {}) {
  await probe.ok("add_node", { type, name, ...more });
}

describe("undo of delete_nodes", () => {
  test("a deleted node that came back with undo is saved again", async () => {
    const path = await freshScene();
    await add("Sprite2D", "Yeşil Düşman");
    await add("Node2D", "Child", { parent_path: "Yeşil Düşman" });
    await probe.ok("save_scene");
    await probe.ok("delete_nodes", { node_paths: ["Yeşil Düşman"] });
    await probe.undo();
    await probe.ok("save_scene");
    expect(await probe.nodesOnDisk(path)).toEqual(["Yeşil Düşman", "Yeşil Düşman/Child"]);
  });
  test("siblings deleted in another order come back in their old order", async () => {
    await freshScene();
    for (const name of ["A", "B", "C", "D"]) await add("Node2D", name);
    await probe.ok("delete_nodes", { node_paths: ["C", "A"] });
    await probe.undo();
    expect(await probe.run("return scene_root.get_children().map(func(n): return str(n.name))")).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
  });
  test("a node deleted together with its own child comes back whole", async () => {
    const path = await freshScene();
    await add("Node2D", "A");
    await add("Node2D", "B", { parent_path: "A" });
    await probe.ok("delete_nodes", { node_paths: ["A", "A/B"] });
    await probe.undo();
    await probe.ok("save_scene");
    expect(await probe.nodesOnDisk(path)).toEqual(["A", "A/B"]);
  });
});

describe("inside an instanced scene: works on disk, or says no", () => {
  async function sceneWithEnemy() {
    const path = await freshScene();
    await add("res://enemy.tscn", "Enemy");
    return path;
  }
  /** True when the tool refused, or the change is in the file. */
  async function honest(path: string, tool: string, input: Record<string, unknown>, check: string) {
    const outcome = await probe.call(tool, input);
    await probe.ok("save_scene");
    if (outcome.isError || /warning|not saved|editable/i.test(outcome.text)) return true;
    return probe.run<boolean>(`
var fresh = ResourceLoader.load("${path}", "", ResourceLoader.CACHE_MODE_IGNORE_DEEP).instantiate()
var good = (func(root): return ${check}).call(fresh)
fresh.free()
return good`);
  }
  test("set_properties", async () => {
    const path = await sceneWithEnemy();
    expect(
      await honest(
        path,
        "set_properties",
        { node_path: "Enemy/Body", properties: { position: [50, 60] } },
        'root.get_node("Enemy/Body").position == Vector2(50, 60)',
      ),
    ).toBe(true);
  });
  test("add_node", async () => {
    const path = await sceneWithEnemy();
    expect(
      await honest(
        path,
        "add_node",
        { type: "Label", name: "Tag", parent_path: "Enemy/Body" },
        'root.has_node("Enemy/Body/Tag")',
      ),
    ).toBe(true);
  });
  test("delete_nodes", async () => {
    const path = await sceneWithEnemy();
    expect(
      await honest(path, "delete_nodes", { node_paths: ["Enemy/Hand"] }, 'not root.has_node("Enemy/Hand")'),
    ).toBe(true);
  });
  test("rename_node", async () => {
    const path = await sceneWithEnemy();
    expect(
      await honest(
        path,
        "rename_node",
        { node_path: "Enemy/Hand", new_name: "Arm" },
        'root.has_node("Enemy/Arm")',
      ),
    ).toBe(true);
  });
  test("move_node", async () => {
    const path = await sceneWithEnemy();
    expect(
      await honest(
        path,
        "move_node",
        { node_path: "Enemy/Hand", new_parent_path: "." },
        'root.has_node("Hand") and not root.has_node("Enemy/Hand")',
      ),
    ).toBe(true);
  });
  test("attach_script", async () => {
    const path = await sceneWithEnemy();
    expect(
      await honest(
        path,
        "attach_script",
        { node_path: "Enemy/Body", script_path: "res://stats.gd" },
        'root.get_node("Enemy/Body").get_script() != null',
      ),
    ).toBe(true);
  });
  test("set_groups", async () => {
    const path = await sceneWithEnemy();
    expect(
      await honest(
        path,
        "set_groups",
        { node_path: "Enemy/Body", add: ["bodies"] },
        'root.get_node("Enemy/Body").is_in_group("bodies")',
      ),
    ).toBe(true);
  });
  test("connect_signal", async () => {
    const path = await sceneWithEnemy();
    expect(
      await honest(
        path,
        "connect_signal",
        { from_node: "Enemy/Body", signal: "visibility_changed", to_node: ".", method: "queue_redraw" },
        'root.get_node("Enemy/Body").visibility_changed.get_connections().size() > 0',
      ),
    ).toBe(true);
  });
});

describe("properties", () => {
  test("a resource and its settings in one call", async () => {
    await freshScene();
    await add("CollisionShape2D", "Shape");
    await probe.call("set_properties", {
      node_path: "Shape",
      properties: { shape: "RectangleShape2D", "shape:size": [32, 48] },
    });
    expect(await probe.run('return str(node("Shape").shape.size)')).toBe("(32.0, 48.0)");
  });
  test("undo of a resource and its settings", async () => {
    await freshScene();
    await add("CollisionShape2D", "Shape");
    await probe.ok("set_properties", {
      node_path: "Shape",
      properties: { shape: "CircleShape2D", "shape:radius": 24 },
    });
    await probe.undo();
    expect(await probe.run('return node("Shape").shape == null')).toBe(true);
  });
  test("a misspelled sub-property is refused", async () => {
    await freshScene();
    await add("CollisionShape2D", "Shape", { properties: { shape: "CircleShape2D" } });
    const outcome = await probe.call("set_properties", {
      node_path: "Shape",
      properties: { "shape:radus": 24 },
    });
    expect(outcome.isError).toBe(true);
  });
  test("a setting of an empty resource slot is refused", async () => {
    await freshScene();
    await add("Sprite2D", "S");
    const outcome = await probe.call("set_properties", {
      node_path: "S",
      properties: { "material:blend_mode": 1 },
    });
    expect(outcome.isError).toBe(true);
  });
  test("add_node refuses a misspelled sub-property", async () => {
    await freshScene();
    await add("Sprite2D", "S");
    const outcome = await probe.call("add_node", {
      type: "CollisionShape2D",
      name: "T",
      properties: { shape: "CircleShape2D", "shape:radus": 5 },
    });
    expect(outcome.isError).toBe(true);
  });
  test("reset of a sub-property", async () => {
    await freshScene();
    await add("CollisionShape2D", "Shape", { properties: { shape: "CircleShape2D", "shape:radius": 99 } });
    const outcome = await probe.call("reset_properties", { node_path: "Shape", names: ["shape:radius"] });
    expect(outcome.isError || (await probe.run<number>('return node("Shape").shape.radius')) === 10).toBe(
      true,
    );
  });
  test("reset of an instance goes to the value of its scene, like the revert arrow", async () => {
    await freshScene();
    await add("res://enemy.tscn", "Enemy", { properties: { scale: [5, 5] } });
    await probe.ok("reset_properties", { node_path: "Enemy", names: ["scale"] });
    expect(await probe.run('return str(node("Enemy").scale)')).toBe("(2.0, 2.0)");
  });
  test("position inside a container: not reported as changed when it does not stay", async () => {
    await freshScene("Control");
    await add("VBoxContainer", "Box");
    await add("Button", "Oyna", { parent_path: "Box", properties: { text: "Oyna" } });
    await probe.run("await tree.process_frame\nawait tree.process_frame\nreturn 1");
    const outcome = await probe.call("set_properties", {
      node_path: "Box/Oyna",
      properties: { position: [100, 50], size: [300, 80] },
    });
    const later = await probe.run<string>(
      'node("Box").queue_sort()\nawait tree.process_frame\nawait tree.process_frame\nreturn str(node("Box/Oyna").position)',
    );
    expect(outcome.isError || /container/i.test(outcome.text) || later === "(100.0, 50.0)").toBe(true);
  });
  test("a node of the wrong class for an exported node property is refused", async () => {
    await freshScene();
    await add("Sprite2D", "S");
    await probe.ok("attach_script", { node_path: ".", script_path: "res://stats.gd" });
    const outcome = await probe.call("set_properties", { node_path: ".", properties: { target: "S" } });
    expect(outcome.isError).toBe(true);
  });
  test("removing a script and undo keeps the exported values", async () => {
    const path = await freshScene();
    await probe.ok("attach_script", { node_path: ".", script_path: "res://stats.gd" });
    await probe.ok("set_properties", { node_path: ".", properties: { health: 7 } });
    await probe.ok("attach_script", { node_path: ".", script_path: "" });
    await probe.undo();
    await probe.ok("save_scene");
    expect(await probe.disk(path)).toContain("health = 7");
  });
});

describe("names and places", () => {
  test("rename_node: an animation of the node still works, or the answer says it broke", async () => {
    await freshScene();
    await add("Sprite2D", "Old");
    await add("AnimationPlayer", "Anim");
    await add("RemoteTransform2D", "Remote", { properties: { remote_path: "../Old" } });
    await probe.ok("create_animation", {
      node_path: "Anim",
      animation: "go",
      length: 1,
      tracks: [{ path: "Old:position", keys: [{ time: 0, value: [0, 0] }] }],
    });
    const outcome = await probe.ok("rename_node", { node_path: "Old", new_name: "New" });
    const paths = await probe.run<string[]>(
      'return [str(node("Anim").get_animation("go").track_get_path(0)), str(node("Remote").remote_path)]',
    );
    expect(/anim|track|path/i.test(outcome.text) || paths.join() === "New:position,../New").toBe(true);
  });
  test("move_node into a parent with the same name, undo gives the old name", async () => {
    await freshScene();
    await add("Node2D", "Parent");
    await add("Node2D", "Coin", { parent_path: "Parent" });
    await add("Node2D", "Coin");
    await probe.ok("move_node", { node_path: "Coin", new_parent_path: "Parent" });
    await probe.undo();
    expect(await probe.run('return scene_root.has_node("Coin")')).toBe(true);
  });
  test("a scene inside itself is refused", async () => {
    const path = await freshScene();
    const outcome = await probe.call("add_node", { type: path, name: "Self" });
    if (!outcome.isError) await probe.undo();
    expect(outcome.isError).toBe(true);
  });
  test("duplicate keeps editable children and their changes", async () => {
    const path = await freshScene();
    await add("res://enemy.tscn", "Enemy");
    await probe.run('scene_root.set_editable_instance(node("Enemy"), true)');
    await probe.ok("set_properties", { node_path: "Enemy/Body", properties: { position: [50, 60] } });
    await probe.ok("duplicate_node", { node_path: "Enemy", new_name: "Enemy2" });
    await probe.ok("save_scene");
    expect(
      await probe.run(`var r = ResourceLoader.load("${path}", "", ResourceLoader.CACHE_MODE_IGNORE_DEEP).instantiate()
var p = str(r.get_node("Enemy/Body").position) + str(r.get_node("Enemy2/Body").position)
r.free()
return p`),
    ).toBe("(50.0, 60.0)(50.0, 60.0)");
  });
});

describe("scene files", () => {
  test("open_scene refuses a script", async () => {
    const outcome = await probe.call("open_scene", { path: "res://player.gd" });
    expect(outcome.isError).toBe(true);
  });
  test("create_scene with overwrite on the open scene gives the new scene", async () => {
    const path = await freshScene();
    await add("Sprite2D", "OldNode");
    await probe.ok("save_scene");
    await probe.ok("create_scene", {
      path,
      root_type: "Node3D",
      root_name: "Fresh",
      overwrite: true,
    });
    await probe.ok("save_scene");
    expect(await probe.disk(path)).toContain('[node name="Fresh" type="Node3D"');
    expect(await probe.disk(path)).not.toContain("OldNode");
  });
});

describe("controls: the checks of this file see a change that did work", () => {
  test("nodes, deletion, editable instance", async () => {
    const path = await freshScene();
    await add("Node2D", "A");
    await add("Node2D", "B", { parent_path: "A" });
    await add("res://enemy.tscn", "Enemy");
    await probe.run('scene_root.set_editable_instance(node("Enemy"), true)');
    await probe.ok("set_properties", { node_path: "Enemy/Body", properties: { position: [50, 60] } });
    await probe.ok("set_groups", { node_path: "Enemy/Body", add: ["bodies"] });
    await probe.ok("save_scene");
    expect(await probe.nodesOnDisk(path)).toEqual(["A", "A/B", "Enemy", "Enemy/Body", "Enemy/Hand"]);
    expect(await probe.disk(path)).toContain("position = Vector2(50, 60)");
    expect(await probe.disk(path)).toContain('groups=["bodies"]');
    await probe.ok("delete_nodes", { node_paths: ["A"] });
    await probe.ok("save_scene");
    expect(await probe.nodesOnDisk(path)).toEqual(["Enemy", "Enemy/Body", "Enemy/Hand"]);
    // Undo without saving in between, seen by the scene itself.
    await probe.undo();
    expect(
      await probe.run(
        'return [scene_root.has_node("A"), node("A").owner == null, node("A/B").owner == scene_root]',
      ),
    ).toEqual([true, false, true]);
  });
  test("add, set, group, rename, duplicate, signal: undo and redo reach the file", async () => {
    const path = await freshScene();
    await add("Sprite2D", "Kahraman Bir");
    await probe.ok("set_properties", { node_path: "Kahraman Bir", properties: { position: [3, 4] } });
    await probe.ok("set_groups", { node_path: "Kahraman Bir", add: ["oyuncu"] });
    await probe.ok("connect_signal", {
      from_node: "Kahraman Bir",
      signal: "visibility_changed",
      to_node: ".",
      method: "queue_redraw",
    });
    await probe.ok("rename_node", { node_path: "Kahraman Bir", new_name: "Kahraman İki" });
    await probe.ok("duplicate_node", { node_path: "Kahraman İki", new_name: "Kopya" });
    await probe.ok("save_scene");
    const full = await probe.disk(path);
    for (const part of ["Kahraman İki", "Kopya", "oyuncu", "[connection", "Vector2(3, 4)"])
      expect(full).toContain(part);
    for (let step = 0; step < 6; step++) await probe.undo();
    await probe.ok("save_scene");
    expect(await probe.nodesOnDisk(path)).toEqual([]);
    for (let step = 0; step < 6; step++) await probe.redo();
    await probe.ok("save_scene");
    const strip = (text: string) => text.replace(/ unique_id=\d+/g, "").replace(/ uid="[^"]*"/g, "");
    expect(strip(await probe.disk(path))).toBe(strip(full));
  });
});

describe("a scene that inherits another one", () => {
  test("delete and rename of a node of the base scene are refused or saved", async () => {
    await Bun.write(
      `${probe.editor.projectPath}/boss.tscn`,
      `[gd_scene load_steps=2 format=3]

[ext_resource type="PackedScene" path="res://enemy.tscn" id="1"]

[node name="Boss" instance=ExtResource("1")]
`,
    );
    await probe.ok("reimport_files", { paths: ["res://boss.tscn"] });
    await probe.ok("open_scene", { path: "res://boss.tscn" });
    const deleted = await probe.call("delete_nodes", { node_paths: ["Hand"] });
    const renamed = await probe.call("rename_node", { node_path: "Body", new_name: "Torso" });
    await probe.ok("save_scene");
    expect(deleted.isError || !(await probe.nodesOnDisk("res://boss.tscn")).includes("Hand")).toBe(true);
    expect(renamed.isError || !(await probe.nodesOnDisk("res://boss.tscn")).includes("Body")).toBe(true);
  });
});

describe("a scene that was never saved", () => {
  test("close_scene refuses to throw it away", async () => {
    // Godot 4.5 cannot add a root node from a script.
    const canAddRoot = await probe.run('return EditorInterface.has_method("add_root_node")');
    if (!String(canAddRoot).includes("true")) return;
    for (let count = 0; count < 60; count++) {
      if ((await probe.call("close_scene", { discard_changes: true })).isError) break;
    }
    await probe.run(
      'var root := Node2D.new()\nroot.name = "Yeni"\nEditorInterface.call("add_root_node", root)\nvar child := Node2D.new()\nchild.name = "Work"\nroot.add_child(child)\nchild.owner = root\nreturn 1',
    );
    await probe.ok("add_node", { type: "Sprite2D", name: "MoreWork" });
    await probe.run("return [scene_root.scene_file_path, scene_root.get_child_count()]");
    const outcome = await probe.call("close_scene");
    expect(outcome.isError).toBe(true);
  });
});
