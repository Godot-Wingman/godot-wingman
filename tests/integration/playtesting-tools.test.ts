/**
 * End-to-end tests of the playtesting toolsets: the editor starts the real game, and the
 * tests play it with real input events and look inside it, like a person testing.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor({ initialToolsets: ["core", "play", "input", "game_inspect", "debug"] });
  if (editor) {
    const started = await editor.callTool("run_game");
    if (started.isError) {
      throw new Error(`run_game failed: ${started.text}`);
    }
  }
}, 300_000);

afterAll(async () => {
  await editor?.callTool("stop_game");
  await editor?.stop();
}, 30_000);

async function readPlayerX(testEditor: TestEditor): Promise<number> {
  const properties = parseJson<{ values: { position: string } }>(
    await testEditor.callTool("get_game_properties", { node_path: "Player", names: ["position"] }),
  );
  const match = /Vector2\(([-\d.e]+),/.exec(properties.values.position);
  return Number(match?.[1]);
}

interface RecordedMouseEvent {
  kind: "button" | "motion";
  x: number;
  y: number;
  button: number;
  pressed: boolean;
  time: number;
}

const MOUSE_RECORDER_SOURCE = `extends Node
var events := []

func _input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		events.append({"kind": "motion", "x": event.position.x, "y": event.position.y, "button": 0, "pressed": false, "time": Time.get_ticks_msec()})
	elif event is InputEventMouseButton:
		events.append({"kind": "button", "x": event.position.x, "y": event.position.y, "button": event.button_index, "pressed": event.pressed, "time": Time.get_ticks_msec()})
`;

/** Puts a node in the running game that writes down the mouse events its _input() gets. */
async function recordMouseEvents(testEditor: TestEditor): Promise<void> {
  const outcome = await testEditor.callTool("execute_game_script", {
    code: `var old = tree.root.get_node_or_null("MouseRecorder")
if old != null: old.free()
var source := GDScript.new()
source.source_code = ${JSON.stringify(MOUSE_RECORDER_SOURCE)}
source.reload()
var recorder = source.new()
recorder.name = "MouseRecorder"
tree.root.add_child(recorder)
return true`,
  });
  expect(outcome.isError).toBe(false);
}

async function readMouseEvents(testEditor: TestEditor): Promise<RecordedMouseEvent[]> {
  const outcome = await testEditor.callTool("execute_game_script", {
    code: 'return tree.root.get_node("MouseRecorder").events',
  });
  return parseJson<{ result: RecordedMouseEvent[] }>(outcome).result;
}

describe("playing the game", () => {
  test("get_game_state and get_game_tree describe the running game", async () => {
    if (!editor) return;
    const state = parseJson<{ current_scene: string; paused: boolean }>(
      await editor.callTool("get_game_state"),
    );
    expect(state.current_scene).toBe("res://main.tscn");
    expect(state.paused).toBe(false);
    const tree = parseJson<{ tree: string }>(await editor.callTool("get_game_tree"));
    expect(tree.tree).toContain("Player (CharacterBody2D) at Vector2(100, 200)");
  });

  test("the game bridge leaves project.godot as soon as the game runs", async () => {
    if (!editor) return;
    // An export made while the game runs must not list the bridge as an autoload.
    const projectFile = await Bun.file(join(editor.projectPath, "project.godot")).text();
    expect(projectFile).not.toContain("GodotWingmanGameBridge");
  });

  test("holding the Right key moves the player like a real key press", async () => {
    if (!editor) return;
    const startX = await readPlayerX(editor);
    const pressed = await editor.callTool("press_input", { input: "key:Right", hold_seconds: 0.5 });
    expect(pressed.isError).toBe(false);
    const endX = await readPlayerX(editor);
    // SPEED is 200 px/s, so half a second moves the player about 100 px.
    expect(endX - startX).toBeGreaterThan(50);
    expect(endX - startX).toBeLessThan(160);
  });

  test("input_sequence plays timed steps", async () => {
    if (!editor) return;
    const startX = await readPlayerX(editor);
    const outcome = parseJson<{ performed: string[] }>(
      await editor.callTool("input_sequence", {
        steps: [{ press: "key:Left" }, { wait_seconds: 0.3 }, { release: "key:Left" }],
      }),
    );
    expect(outcome.performed).toHaveLength(3);
    expect(await readPlayerX(editor)).toBeLessThan(startX);
  });

  test("input_sequence waits for game conditions and releases held keys when a step fails", async () => {
    if (!editor) return;
    const startX = await readPlayerX(editor);
    const outcome = parseJson<{ performed: string[] }>(
      await editor.callTool("input_sequence", {
        steps: [
          { press: "key:Right" },
          { wait_until: `node("Player").position.x > ${startX + 40}`, timeout_seconds: 5 },
          { release: "key:Right" },
        ],
      }),
    );
    expect(outcome.performed[1]).toContain("waited until");
    expect(await readPlayerX(editor)).toBeGreaterThan(startX + 40);

    const failed = await editor.callTool("input_sequence", {
      steps: [{ press: "key:Right" }, { wait_until: "false", timeout_seconds: 0.3 }],
    });
    expect(failed.isError).toBe(true);
    expect(failed.text).toContain("released key:Right");
    const stoppedX = await readPlayerX(editor);
    await editor.callTool("wait_game", { seconds: 0.3 });
    expect(await readPlayerX(editor)).toBeCloseTo(stoppedX, 0);
  });

  test("wait_until returns once a condition becomes true", async () => {
    if (!editor) return;
    const result = parseJson<{ met: boolean }>(
      await editor.callTool("wait_until", {
        condition: 'node("Player") != null and scene.name == "Main"',
        timeout_seconds: 5,
      }),
    );
    expect(result.met).toBe(true);
    const timedOut = parseJson<{ met: boolean }>(
      await editor.callTool("wait_until", { condition: "false", timeout_seconds: 0.5 }),
    );
    expect(timedOut.met).toBe(false);
  });

  test("a mouse button pressed after mouse_move lands where the mouse was moved", async () => {
    if (!editor) return;
    await recordMouseEvents(editor);
    await editor.callTool("input_sequence", { steps: [{ mouse_move: [150, 90] }] });
    // The person's own pointer rests somewhere else, and the game window hears of it.
    await editor.callTool("execute_game_script", {
      code: `var own_pointer := InputEventMouseMotion.new()
own_pointer.position = Vector2(5, 5)
own_pointer.global_position = own_pointer.position
Input.parse_input_event(own_pointer)
await tree.process_frame
return true`,
    });
    const outcome = await editor.callTool("input_sequence", {
      steps: [{ press: "mouse:left" }, { wait_frames: 2 }, { release: "mouse:left" }, { tap: "mouse:right" }],
    });
    expect(outcome.isError).toBe(false);
    const events = await readMouseEvents(editor);
    const buttonEvents = events.filter((event) => event.kind === "button");
    expect(buttonEvents.map((event) => [event.button, event.pressed])).toEqual([
      [1, true],
      [1, false],
      [2, true],
      [2, false],
    ]);
    // The same place the move reported, in the pixels the game's own _input() gets.
    const moved = events.find((event) => event.kind === "motion");
    for (const event of buttonEvents) {
      expect([event.x, event.y]).toEqual([moved?.x ?? 0, moved?.y ?? 0]);
    }
    expect(Math.round(moved?.x ?? 0)).toBe(150);
    expect(Math.round(moved?.y ?? 0)).toBe(90);
  });

  test("mouse_drag holds the button for the asked time, however fast the game draws", async () => {
    if (!editor) return;
    await recordMouseEvents(editor);
    const dragged = await editor.callTool("mouse_drag", { from: [20, 20], to: [120, 60], seconds: 0.6 });
    expect(dragged.isError).toBe(false);
    const events = await readMouseEvents(editor);
    const pressed = events.find((event) => event.kind === "button" && event.pressed);
    const released = events.find((event) => event.kind === "button" && !event.pressed);
    const heldMilliseconds = (released?.time ?? 0) - (pressed?.time ?? 0);
    expect(heldMilliseconds).toBeGreaterThanOrEqual(590);
    expect(heldMilliseconds).toBeLessThan(1500);
    expect([Math.round(released?.x ?? 0), Math.round(released?.y ?? 0)]).toEqual([120, 60]);
  });

  test("pause_game and step_frames control time", async () => {
    if (!editor) return;
    await editor.callTool("pause_game", { paused: true });
    const stepped = parseJson<{ stepped_frames: number; paused: boolean }>(
      await editor.callTool("step_frames", { count: 5 }),
    );
    expect(stepped).toEqual({ stepped_frames: 5, paused: true });

    // The game really runs that many physics frames, also a single one.
    await editor.callTool("execute_game_script", {
      code: [
        "var counter_script := GDScript.new()",
        'counter_script.source_code = "extends Node\\nvar ticks := 0\\nfunc _physics_process(_delta: float) -> void:\\n\\tticks += 1\\n"',
        "counter_script.reload()",
        "var counter := Node.new()",
        'counter.name = "PhysicsFrameCounter"',
        "counter.set_script(counter_script)",
        "scene.add_child(counter)",
        "return true",
      ].join("\n"),
    });
    const testEditor = editor;
    const readTicks = async () =>
      parseJson<{ result: number }>(
        await testEditor.callTool("execute_game_script", {
          code: 'return node("PhysicsFrameCounter").ticks',
        }),
      ).result;
    const ticksBefore = await readTicks();
    await editor.callTool("step_frames", { count: 5 });
    expect(await readTicks()).toBe(ticksBefore + 5);
    await editor.callTool("step_frames", { count: 1 });
    expect(await readTicks()).toBe(ticksBefore + 6);
    await editor.callTool("pause_game", { paused: false });
  });

  test("execute_game_script and set_game_properties work on live nodes", async () => {
    if (!editor) return;
    await editor.callTool("set_game_properties", {
      node_path: "Label",
      properties: { text: "Changed live" },
    });
    const result = parseJson<{ result: string; printed: string[] }>(
      await editor.callTool("execute_game_script", {
        code: 'print("from the game")\nreturn node("Label").text',
      }),
    );
    expect(result.result).toBe("Changed live");
    expect(result.printed).toContain("from the game");
  });

  test("execute_game_script reports a parse error without freezing the game, and can await", async () => {
    if (!editor) return;
    const broken = await editor.callTool("execute_game_script", { code: "var a := 1\nvar a := 2\nreturn a" });
    expect(broken.isError).toBe(true);
    expect(broken.text).toContain("SCRIPT_COMPILE_ERROR");
    // The game is still running normally: frames go on and a later script can wait for one.
    const awaited = parseJson<{ result: number }>(
      await editor.callTool("execute_game_script", {
        code: "await tree.physics_frame\nawait tree.physics_frame\nreturn 7",
        timeout_seconds: 10,
      }),
    );
    expect(awaited.result).toBe(7);
  });

  test("get_game_logs and get_performance read diagnostics", async () => {
    if (!editor) return;
    const logs = parseJson<{ captured: boolean; entries: { message: string }[] }>(
      await editor.callTool("get_game_logs", { search: "from the game" }),
    );
    expect(logs.captured).toBe(true);
    expect(logs.entries.length).toBeGreaterThan(0);
    const performance = await editor.callTool("get_performance");
    expect(performance.text).toContain("nodes:");
  });

  test("take_game_screenshot explains that headless games have no picture", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("take_game_screenshot");
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("NO_DISPLAY");
  });
});
