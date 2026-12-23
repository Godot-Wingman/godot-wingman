/**
 * Small traps of everyday work, against a real, headless Godot editor: files moved while a
 * scene is open, wrong arguments for a method of the game, a taken port, an editor that
 * crashed and left its registry file behind.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { ALL_TOOLSETS } from "../../server/src/tools/toolsets.ts";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

let editor: TestEditor | null = null;

const TARGET_SCRIPT = `extends Node2D

func aim_at(target: Vector2, strength: float = 1.0) -> String:
	return "%s %s" % [target, strength]

func break_down() -> void:
	var nothing: Node = null
	nothing.queue_free()
`;

beforeAll(async () => {
  editor = await startTestEditor({
    initialToolsets: ALL_TOOLSETS.map((toolset) => toolset.name),
    prepareProject: async (projectPath) => {
      await Bun.write(join(projectPath, "target.gd"), TARGET_SCRIPT);
      const mainScene = join(projectPath, "main.tscn");
      const text = await Bun.file(mainScene).text();
      await Bun.write(
        mainScene,
        `${text
          .replace("load_steps=2", "load_steps=3")
          .replace(
            '\n[node name="Main"',
            '\n[ext_resource type="Script" path="res://target.gd" id="2_target"]\n\n[node name="Main"',
          )}\n[node name="Target" type="Node2D" parent="."]\nscript = ExtResource("2_target")\n`,
      );
    },
  });
}, 240_000);

afterAll(async () => {
  await editor?.callTool("stop_game");
  await editor?.stop();
}, 30_000);

async function call(name: string, toolArguments: Record<string, unknown> = {}) {
  const outcome = await (editor as TestEditor).callTool(name, toolArguments);
  if (outcome.isError) {
    throw new Error(`${name}: ${outcome.text}`);
  }
  return outcome;
}

function readProjectFile(relativePath: string): Promise<string> {
  return Bun.file(join((editor as TestEditor).projectPath, relativePath)).text();
}

describe("answers that were misleading", () => {
  test("validate_script says that a scene is not a script", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("validate_script", { path: "res://main.tscn" });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("NOT_A_SCRIPT");
  });

  test("list_autoloads gives the file, not its uid", async () => {
    if (!editor) return;
    await call("create_script", { path: "res://game_state.gd", content: "extends Node\n" });
    await call("add_autoload", { name: "GameState", path: "res://game_state.gd" });
    expect((await call("list_autoloads")).text).toContain("res://game_state.gd");
    await call("remove_autoload", { name: "GameState" });
  });

  test("list_files goes on where a long list stopped", async () => {
    if (!editor) return;
    await mkdir(join(editor.projectPath, "many"), { recursive: true });
    for (const name of ["a", "b", "c", "d", "e"]) {
      await call("write_file", { path: `res://many/${name}.json`, content: "{}" });
    }
    type Page = { files: string[]; total: number; next_offset?: number };
    const first = parseJson<Page>(await call("list_files", { path: "res://many", limit: 3 }));
    expect(first.files).toHaveLength(3);
    expect(first).toMatchObject({ total: 5, next_offset: 3 });
    const rest = parseJson<Page>(await call("list_files", { path: "res://many", limit: 3, offset: 3 }));
    expect(rest.files).toHaveLength(2);
    expect(rest.next_offset).toBeUndefined();
    expect(new Set([...first.files, ...rest.files]).size).toBe(5);
  });

  test("a child named like the root can be reached", async () => {
    if (!editor) return;
    await call("add_node", { type: "Marker2D", name: "Main" });
    expect((await call("get_properties", { node_path: "Main" })).text).toContain("Marker2D");
    await call("delete_nodes", { node_paths: ["Main"] });
    // Without such a child the root's name still means the root.
    expect(parseJson<{ class: string }>(await call("get_properties", { node_path: "Main" })).class).toBe(
      "Node2D",
    );
    await call("save_scene");
  });
});

describe("moving files a scene uses", () => {
  test("is refused while an open scene that uses the file has unsaved changes", async () => {
    if (!editor) return;
    await call("set_properties", { node_path: "Label", properties: { text: "Not saved" } });
    const outcome = await editor.callTool("move_file", {
      from: "res://player.gd",
      to: "res://scripts/player.gd",
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("UNSAVED_CHANGES");
    expect(existsSync(join(editor.projectPath, "player.gd"))).toBe(true);
    await call("save_scene");
  });

  test("an open scene does not bring the old path back when it is saved later", async () => {
    if (!editor) return;
    await call("move_file", { from: "res://player.gd", to: "res://scripts/player.gd" });
    await call("set_properties", { node_path: "Label", properties: { text: "After the move" } });
    await call("save_scene");
    const scene = await readProjectFile("main.tscn");
    expect(scene).toContain("After the move");
    expect(scene).toContain("res://scripts/player.gd");
    expect(scene).not.toContain('"res://player.gd"');
  });

  test("a moved scene that is open is saved at its new place", async () => {
    if (!editor) return;
    await call("create_scene", { path: "res://level.tscn", root_type: "Node2D" });
    await call("move_file", { from: "res://level.tscn", to: "res://levels/level.tscn" });
    await call("add_node", { type: "Node2D", name: "AddedLater" });
    await call("save_scene");
    expect(existsSync(join(editor.projectPath, "level.tscn"))).toBe(false);
    expect(await readProjectFile("levels/level.tscn")).toContain("AddedLater");
    await call("open_scene", { path: "res://main.tscn" });
  });
});

describe("moving the main scene", () => {
  test("the project keeps starting with it", async () => {
    if (!editor) return;
    await call("set_project_settings", { settings: { "application/run/main_scene": "res://main.tscn" } });
    await call("move_file", { from: "res://main.tscn", to: "res://scenes/main.tscn" });
    // Saves project.godot again from what the editor has in memory.
    await call("set_project_settings", { settings: { "application/config/description": "Saved again" } });
    const projectFile = await readProjectFile("project.godot");
    expect(projectFile).toContain("Saved again");
    expect(projectFile).not.toContain('"res://main.tscn"');
    await call("open_scene", { path: "res://scenes/main.tscn" });
  });
});

describe("call_game_method", () => {
  test("converts arguments to the method's types and reports wrong ones", async () => {
    if (!editor) return;
    await call("run_game");
    const callTarget = (method: string, methodArguments: unknown[]) =>
      (editor as TestEditor).callTool("call_game_method", {
        node_path: "Target",
        method,
        arguments: methodArguments,
      });
    const good = await callTarget("aim_at", [[3, 4]]);
    expect(good.isError).toBe(false);
    expect(good.text).toContain("(3.0, 4.0) 1.0");

    const wrongType = await callTarget("aim_at", ["somewhere"]);
    expect(wrongType.isError).toBe(true);
    expect(wrongType.text).toContain("INVALID_ARGUMENTS");

    const wrongCount = await callTarget("aim_at", []);
    expect(wrongCount.isError).toBe(true);
    expect(wrongCount.text).toContain("INVALID_ARGUMENTS");

    const broken = await callTarget("break_down", []);
    expect(broken.text).toContain("null");
    expect(broken.text).toContain("errors_and_warnings");
    await call("stop_game");
  });
});
