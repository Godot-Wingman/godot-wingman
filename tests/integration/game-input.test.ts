import { beforeAll, describe, expect, test } from "bun:test";
import { useTestProject } from "../helpers/test-project.ts";

describe("Game UI", () => {
  const { json, ok, runInGame, editor } = useTestProject();
  beforeAll(async () => {
    await ok("run_game");
  }, 25000);
  beforeAll(async () => {
    await runInGame(`root.size = Vector2i(900,600)
await tree.process_frame
for n in ["Decoy","Target"]:
	var layer = CanvasLayer.new()
	layer.name = n
	scene.add_child(layer)
	if n == "Target": layer.offset = Vector2(300,0)
	var b = Button.new()
	b.name = "Btn"
	b.text = n
	b.position = Vector2(40,80)
	b.size = Vector2(100,50)
	b.toggle_mode = true
	layer.add_child(b)
await tree.process_frame
return true`);
  });
  test("mouse_click reaches viewport position", async () => {
    expect(await runInGame('return node("Target/Btn").get_global_transform_with_canvas().origin')).toBe(
      "Vector2(340, 80)",
    );
    await ok("mouse_click", { position: [390, 105] });
    expect(await runInGame('return node("Target/Btn").button_pressed')).toBe(true);
  });
  test("list_ui_elements includes CanvasLayer offset", async () => {
    const button = (await json("list_ui_elements")).elements.find(
      (element: { text?: string }) => element.text === "Target",
    );
    expect(button.rect).toContain("340");
  });
  test("click_ui_element hits Target instead of Decoy", async () => {
    await runInGame('node("Target/Btn").button_pressed = false');
    await json("click_ui_element", { text: "Target" });
    expect(
      await runInGame('return [node("Target/Btn").button_pressed,node("Decoy/Btn").button_pressed]'),
    ).toEqual([true, false]);
  });
  test("type_text preserves Unicode in LineEdit", async () => {
    await runInGame(`var edit = LineEdit.new()
edit.name="Edit"
scene.add_child(edit)
edit.grab_focus()
await tree.process_frame
return true`);
    const text = "Åß 你好!😀";
    await ok("type_text", { text });
    expect(await runInGame('return node("Edit").text')).toBe(text);
  });
  test("type_text enters a newline in TextEdit", async () => {
    await runInGame(`var edit = TextEdit.new()
edit.name="Multi"
scene.add_child(edit)
edit.grab_focus()
await tree.process_frame
return true`);
    const text = "one\ntwo";
    await ok("type_text", { text });
    expect(await runInGame('return node("Multi").text')).toBe(text);
  });
  test("capture_frames reports no display headless", async () => {
    const outcome = await editor().callTool("capture_frames", { count: 2 });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("headless");
  });
  test("set_time_scale changes Engine while paused", async () => {
    await runInGame("tree.paused = true");
    await ok("set_time_scale", { time_scale: 0.25 });
    expect(await runInGame("return Engine.time_scale")).toBe(0.25);
    await ok("set_time_scale", { time_scale: 1 });
    await runInGame("tree.paused = false");
  });
});

describe("Event recorder", () => {
  const { ok, runInGame } = useTestProject();
  beforeAll(async () => {
    await ok("run_game");
  }, 25000);
  const recorder = `extends Node
var events=[]
var physics=0
var elapsed=0.0
func _physics_process(delta):
	physics+=1
	elapsed+=delta
func _input(e):
	if e is InputEventMouseMotion:
		events.append(["move",e.position.x,e.relative.x,e.screen_relative.x,e.button_mask])
	if e is InputEventMouseButton:
		events.append(["click",e.position.x,e.position.y,e.pressed,e.button_mask,e.double_click])
	if e is InputEventKey and e.pressed:
		events.append(["key",e.keycode,e.ctrl_pressed,e.shift_pressed])
`;
  beforeAll(async () => {
    const size = await runInGame(`root.size=Vector2i(1000,600)
root.content_scale_size=Vector2i(500,300)
root.content_scale_mode=Window.CONTENT_SCALE_MODE_VIEWPORT
root.content_scale_aspect=Window.CONTENT_SCALE_ASPECT_KEEP
var s=GDScript.new()
s.source_code=${JSON.stringify(recorder)}
s.reload()
var n=s.new()
n.name="Probe"
scene.add_child(n)
await tree.process_frame
return [root.get_visible_rect().size,root.get_screen_transform()]`);
    expect(size[0]).toBe("Vector2(500, 300)");
  });
  test("mouse_click at 2x stretch sends the requested viewport pixels", async () => {
    await ok("mouse_click", { position: [140, 120], double: true });
    const events = await runInGame('return node("Probe").events');
    expect(
      events
        .filter((event: unknown[]) => event[0] === "click" && event[3])
        .map((event: unknown[]) => [event[1], event[2], event[5]]),
    ).toEqual([
      [140, 120, false],
      [140, 120, true],
    ]);
  });
  async function record(name: string, args: Record<string, unknown>) {
    await runInGame('node("Probe").events.clear()');
    await ok(name, args);
    return await runInGame('return node("Probe").events');
  }
  test("mouse_drag reports the distance in viewport pixels and in window pixels", async () => {
    await ok("input_sequence", { steps: [{ mouse_move: [20, 100] }] });
    const events = await record("mouse_drag", { from: [20, 100], to: [220, 100], seconds: 0.2 });
    const moves = events.filter((event: unknown[]) => event[0] === "move");
    expect(moves.at(-1)[1]).toBeCloseTo(220);
    const sum = (index: number) =>
      Math.round(moves.reduce((total: number, event: unknown[]) => total + Number(event[index]), 0));
    expect([sum(2), sum(3)]).toEqual([200, 400]);
  });
  test("input_sequence mouse_move while pressed carries held button", async () => {
    const events = await record("input_sequence", {
      steps: [
        { mouse_move: [20, 30] },
        { press: "mouse:left" },
        { mouse_move: [80, 30] },
        { release: "mouse:left" },
      ],
    });
    expect(events.find((event: unknown[]) => event[0] === "move" && event[1] === 80)?.[4]).toBe(1);
  });
  test("input_sequence mouse_move supplies relative motion", async () => {
    const events = await record("input_sequence", {
      steps: [{ mouse_move: [20, 30] }, { mouse_move: [80, 30] }],
    });
    expect(events.at(-1)[2]).toBe(60);
  });
  test("press_input Ctrl++ preserves control", async () => {
    const events = await record("press_input", { input: "key:Ctrl++" });
    expect(events[0][2]).toBe(true);
  });
  test("step_frames counts only requested physics ticks", async () => {
    await ok("pause_game", { paused: true });
    await runInGame('node("Probe").physics=0');
    await ok("step_frames", { count: 3 });
    expect(await runInGame('return node("Probe").physics')).toBe(3);
    await ok("pause_game", { paused: false });
  });
  test("step_frames at quarter speed moves physics by a quarter", async () => {
    await ok("pause_game", { paused: true });
    try {
      await ok("set_time_scale", { time_scale: 0.25 });
      await runInGame('node("Probe").elapsed=0.0');
      await ok("step_frames", { count: 4 });
      expect(await runInGame('return node("Probe").elapsed * Engine.physics_ticks_per_second')).toBeCloseTo(
        1,
        4,
      );
    } finally {
      await ok("set_time_scale", { time_scale: 1 });
      await ok("pause_game", { paused: false });
    }
  });
  test("input_sequence held modifier affects subsequent key", async () => {
    const events = await record("input_sequence", {
      steps: [{ press: "key:Shift" }, { tap: "key:A" }, { release: "key:Shift" }],
    });
    expect(events.at(-1)[3]).toBe(true);
  });
});

describe("Viewports and live properties", () => {
  const { ok, runInGame, editor } = useTestProject();
  beforeAll(async () => {
    await ok("set_input_action", { name: "jump", events: ["key:Space", "joy_button:a", "mouse:left"] });
    await ok("run_game");
  }, 25000);
  test("set_input_action matches default input events", async () => {
    const result = await runInGame(`var matched=[]
for e in InputMap.action_get_events("jump"):
	var probe=ClassDB.instantiate(e.get_class())
	if probe is InputEventKey: probe.keycode=KEY_SPACE
	else: probe.button_index=e.button_index
	probe.pressed=true
	matched.append(probe.is_action("jump"))
return matched`);
    expect(result).toEqual([true, true, true]);
  });
  beforeAll(async () => {
    await runInGame(`root.size=Vector2i(900,600)
var c=SubViewportContainer.new()
c.position=Vector2(300,200)
c.size=Vector2(250,150)
c.name="Display"
scene.add_child(c)
var v=SubViewport.new()
v.size=Vector2i(250,150)
v.name="View"
c.add_child(v)
var b=Button.new()
b.name="Play"
b.text="Play"
b.position=Vector2(20,30)
b.size=Vector2(100,50)
b.toggle_mode=true
v.add_child(b)
await tree.process_frame
return [c.get_rect(),b.get_screen_position(),v.get_screen_transform()]`);
  });
  test("mouse_click reaches a button in a SubViewportContainer", async () => {
    await ok("mouse_click", { position: [370, 255] });
    expect(await runInGame('return node("Display/View/Play").button_pressed')).toBe(true);
  });
  test("click_ui_element maps child viewport to root", async () => {
    await runInGame('node("Display/View/Play").button_pressed=false');
    await ok("click_ui_element", { node_path: "Display/View/Play" });
    expect(await runInGame('return node("Display/View/Play").button_pressed')).toBe(true);
  });
  beforeAll(async () => {
    await runInGame(`for n in ["Live","Hidden"]:
	var b=Button.new()
	b.name=n
	b.text=n
	b.position=Vector2(50,300)
	b.size=Vector2(100,50)
	b.toggle_mode=true
	b.visible=n=="Live"
	scene.add_child(b)
await tree.process_frame`);
  });
  test("click_ui_element refuses hidden button over live button", async () => {
    await editor().callTool("click_ui_element", { node_path: "Hidden" });
    expect(await runInGame('return node("Live").button_pressed')).toBe(false);
  });
  test("set_game_properties loads a resource into a null shape slot", async () => {
    expect(await runInGame('return ResourceSaver.save(CircleShape2D.new(),"res://circle.tres")')).toBe(0);
    await ok("set_game_properties", {
      node_path: "Player/CollisionShape2D",
      properties: { shape: "res://circle.tres" },
    });
    expect(await runInGame('return node("Player/CollisionShape2D").shape is CircleShape2D')).toBe(true);
  });

  test("set_game_properties accepts documented shape shorthand in empty slot", async () => {
    await runInGame('node("Player/CollisionShape2D").shape=null');
    await ok("set_game_properties", {
      node_path: "Player/CollisionShape2D",
      properties: { shape: "CircleShape2D", "shape:radius": 24 },
    });
    expect(
      await runInGame('var s=node("Player/CollisionShape2D").shape\nreturn s.radius if s!=null else null'),
    ).toBe(24);
  });
  test("set_game_properties replaces shape with valid sibling class", async () => {
    await runInGame('node("Player/CollisionShape2D").shape=CircleShape2D.new()');
    await ok("set_game_properties", {
      node_path: "Player/CollisionShape2D",
      properties: { shape: "RectangleShape2D" },
    });
    expect(await runInGame('return node("Player/CollisionShape2D").shape is RectangleShape2D')).toBe(true);
  });
  test("mouse_click at fractional canvas_items scale and black bars", async () => {
    await runInGame(`root.size=Vector2i(1200,600)
root.content_scale_size=Vector2i(600,400)
root.content_scale_mode=Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
root.content_scale_aspect=Window.CONTENT_SCALE_ASPECT_KEEP
await tree.process_frame
node("Live").button_pressed=false
return [root.get_visible_rect(),root.get_screen_transform(),node("Live").get_screen_position()]`);
    await ok("mouse_click", { position: [100, 325] });
    expect(await runInGame('return node("Live").button_pressed')).toBe(true);
  });
  test("click_ui_element uses the visible text of a translated button", async () => {
    expect(
      await runInGame(`var translation=Translation.new()
translation.locale="fr"
translation.add_message("PLAY_KEY","Jouer")
TranslationServer.add_translation(translation)
TranslationServer.set_locale("fr")
var btn=node("Live")
btn.text="PLAY_KEY"
await tree.process_frame
return btn.tr(btn.text)`),
    ).toBe("Jouer");
    await runInGame('node("Live").button_pressed=false');
    await ok("click_ui_element", { text: "Jouer" });
    expect(await runInGame('return node("Live").button_pressed')).toBe(true);
  });
});
