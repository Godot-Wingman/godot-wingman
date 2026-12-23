/**
 * Godot freezes a game at every script error until somebody presses Continue. A game an AI
 * started must go on, and the AI must hear about the error without asking for the log.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { ALL_TOOLSETS } from "../../server/src/tools/toolsets.ts";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

let editor: TestEditor | null = null;

const BROKEN_PLAYER = `extends CharacterBody2D

var ticks := 0

func _ready() -> void:
	var missing: Node = null
	missing.queue_free()

func _process(_delta: float) -> void:
	ticks += 1
	if ticks > 30:
		var nothing: Node = null
		nothing.show_me()
`;

beforeAll(async () => {
  editor = await startTestEditor({
    initialToolsets: ALL_TOOLSETS.map((toolset) => toolset.name),
    prepareProject: async (projectPath) => {
      await Bun.write(join(projectPath, "player.gd"), BROKEN_PLAYER);
    },
  });
}, 240_000);

afterAll(async () => {
  await editor?.callTool("stop_game");
  await editor?.stop();
}, 30_000);

test("a game with script errors keeps running and its errors are told", async () => {
  if (!editor) return;
  const started = await editor.callTool("run_game");
  expect(started.isError).toBe(false);
  expect(started.text).toContain("queue_free");
  expect(started.text).toContain("res://player.gd:7");

  await editor.callTool("wait_game", { seconds: 1.5 });
  const readTicks = async () => {
    const outcome = await (editor as TestEditor).callTool("get_game_properties", {
      node_path: "Player",
      names: ["ticks"],
    });
    expect(outcome.isError).toBe(false);
    return parseJson<{ values: { ticks: number }; new_errors?: string[] }>(outcome);
  };
  const first = await readTicks();
  await Bun.sleep(300);
  const second = await readTicks();
  expect(second.values.ticks).toBeGreaterThan(first.values.ticks);
  // The same error every frame is one line with a count.
  expect(second.new_errors).toHaveLength(1);
  expect(second.new_errors?.[0]).toMatch(/show_me.*res:\/\/player\.gd:13.*times/);
  await editor.callTool("stop_game");
});

test("a game the person started and Godot stopped at an error says so at once", async () => {
  if (!editor) return;
  await editor.callTool("execute_editor_script", {
    code: "EditorInterface.play_main_scene()\nawait tree.create_timer(3.0).timeout",
  });
  const startedAt = Date.now();
  const outcome = await editor.callTool("get_game_state");
  expect(outcome.isError).toBe(true);
  expect(outcome.text).toContain("GAME_PAUSED_BY_DEBUGGER");
  expect(Date.now() - startedAt).toBeLessThan(3000);
});
