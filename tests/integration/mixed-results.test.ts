import { afterAll, beforeAll, expect, test } from "bun:test";
import { type Probe, startProbe } from "../helpers/disk-probe.ts";

let probe: Probe;
beforeAll(async () => {
  probe = (await startProbe()) as Probe;
}, 240_000);
afterAll(async () => {
  await probe?.editor.stop();
}, 30_000);
let sceneNumber = 0;
async function freshScene() {
  const path = `res://ek ${++sceneNumber}.tscn`;
  await probe.ok("create_scene", { path, root_name: "Kök" });
  return path;
}

test("connect_signal from a node with parentheses in its name keeps the script valid", async () => {
  await freshScene();
  await probe.ok("create_script", { path: "res://kapi.gd", content: "extends Node2D\n", attach_to: "." });
  await probe.ok("add_node", { type: "Timer", name: "Kapı (1)" });
  await probe.call("connect_signal", {
    from_node: "Kapı (1)",
    signal: "timeout",
    to_node: ".",
  });
  const check = await probe.call("validate_script", { path: "res://kapi.gd" });
  expect(JSON.parse(check.texts[0] ?? "{}").valid).toBe(true);
});
test("move_node of an animated node keeps the animation or says it broke", async () => {
  await freshScene();
  await probe.ok("add_node", { type: "Node2D", name: "Kutu" });
  await probe.ok("add_node", { type: "Sprite2D", name: "S" });
  await probe.ok("add_node", { type: "AnimationPlayer", name: "P" });
  await probe.ok("create_animation", {
    node_path: "P",
    animation: "a",
    tracks: [{ path: "S:position", keys: [{ time: 0, value: [1, 1] }] }],
  });
  const outcome = await probe.ok("move_node", { node_path: "S", new_parent_path: "Kutu" });
  const track = await probe.run('return str(node("P").get_animation("a").track_get_path(0))');
  expect(track === "Kutu/S:position" || /anim|track/i.test(outcome.text)).toBe(true);
});
test("control: two open scenes, undo only touches the one in front", async () => {
  const first = await freshScene();
  await probe.ok("add_node", { type: "Node2D", name: "A" });
  const second = await freshScene();
  await probe.ok("add_node", { type: "Node2D", name: "B" });
  await probe.undo();
  await probe.ok("save_scene");
  await probe.ok("open_scene", { path: first });
  await probe.ok("save_scene");
  expect(await probe.nodesOnDisk(first)).toEqual(["A"]);
  expect(await probe.nodesOnDisk(second)).toEqual([]);
});
test("write_file on a loaded resource, seconds later", async () => {
  const text = (radius: number) =>
    `[gd_resource type="CircleShape2D" format=3]\n\n[resource]\nradius = ${radius}.0\n`;
  await probe.ok("write_file", { path: "res://yaz.tres", content: text(11) });
  await probe.run('Engine.set_meta("kept", load("res://yaz.tres"))\nreturn 1');
  await probe.ok("write_file", { path: "res://yaz.tres", content: text(22) });
  await Bun.sleep(3000);
  expect(await probe.run('return load("res://yaz.tres").radius')).toBe(22);
});
test("add_autoload refuses a script that is no node", async () => {
  await probe.ok("create_script", { path: "res://veri.gd", content: "extends Resource\n" });
  const outcome = await probe.call("add_autoload", { name: "Veri", path: "res://veri.gd" });
  expect(outcome.text).toContain("NOT_A_NODE");
  expect(await probe.run('return ProjectSettings.has_setting("autoload/Veri")')).toBe(false);
});
test("add_autoload refuses the name of a script class", async () => {
  await probe.ok("create_script", { path: "res://score.gd", content: "class_name Score\nextends Node\n" });
  const outcome = await probe.call("add_autoload", { name: "Score", path: "res://score.gd" });
  expect(outcome.text).toContain("NAME_IS_A_CLASS");
});
