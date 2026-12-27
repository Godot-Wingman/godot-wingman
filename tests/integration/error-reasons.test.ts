/** The reasons of real errors of a real Godot, as they go into the usage counts. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { EditorRequestError } from "../../server/src/godot/editor-connection.ts";
import { describeParseProblems, reasonFromError } from "../../server/src/telemetry/error-reasons.ts";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor();
  if (!editor) return;
  await editor.callTool("create_scene", { path: "res://main.tscn", root_type: "Node2D" });
  await editor.callTool("add_node", { type: "Label", name: "SecretLabel" });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

async function reasonOf(method: string, params: Record<string, unknown>): Promise<string> {
  const error = await editor?.requestEditor(method, params).then(
    () => null,
    (failure: EditorRequestError) => failure,
  );
  expect(error).not.toBeNull();
  return reasonFromError(error);
}

const BROKEN_SCRIPTS: [kind: string, body: string][] = [
  ["function_missing", "func _ready() -> void:\n\tsecret_attack()\n"],
  ["name_not_declared", "func _ready() -> void:\n\tprint(secret_name)\n"],
  ["type_missing", "var boss: SecretBoss\n"],
  ["indentation", "func _ready() -> void:\n\tif true:\n\tprint(1)\n"],
  ["indentation", "func _ready() -> void:\n\tprint(1)\n        print(2)\n"],
  ["wrong_type", 'var secret: int = "text"\n'],
  ["argument_count", "func _ready() -> void:\n\tlerp(1)\n"],
  ["preload_missing", 'const SECRET := preload("res://secret.png")\n'],
  ["name_taken", "var secret := 1\nvar secret := 2\n"],
  ["missing_return", "func secret() -> int:\n\tprint(1)\n"],
  ["type_not_inferred", "var secret := null\n"],
  ["member_missing", "func _ready() -> void:\n\tVector2.ZERO.secret()\n"],
  ["annotation", "@secret var speed := 1\n"],
  ["syntax", "func _ready() -> void:\n\tprint((1)\n"],
];

describe("reasons of errors", () => {
  test.each(BROKEN_SCRIPTS)("a broken script: %s", async (kind, body) => {
    if (!editor) return;
    const result = await editor.requestEditor<{ problems: { message: string }[] }>("create_script", {
      path: "res://broken.gd",
      content: `extends Node2D\n${body}`,
      overwrite: true,
    });
    expect([describeParseProblems(result.problems), result.problems[0]?.message]).toEqual([
      kind,
      result.problems[0]?.message,
    ]);
  });

  test("properties: the class and the type of Godot, not the names of the project", async () => {
    if (!editor) return;
    const set = (properties: Record<string, unknown>) =>
      reasonOf("set_properties", { node_path: "SecretLabel", properties });
    expect(await set({ secret: 1 })).toBe("INVALID_PROPERTY:no_such_property.Label");
    expect(await set({ position: "secret" })).toBe("INVALID_PROPERTY:wrong_value.Vector2");
    expect(await set({ groups: ["secret"] })).toBe("INVALID_PROPERTY:use_set_groups");
  });

  test("when the addon itself breaks: the place in its own code, never in a script of the project", async () => {
    if (!editor) return;
    const kindFor = async (file: string) =>
      (
        await editor?.requestEditor<{ result: string }>("execute_script", {
          code: `return load("res://addons/godot_wingman/utils/wingman_error.gd").broke_down("add_node", [{"level": "script_error", "file": "${file}", "line": 257}]).kind`,
        })
      )?.result;
    expect(await kindFor("res://addons/godot_wingman/handlers/scene_handlers.gd")).toBe(
      "handlers/scene_handlers.gd.257",
    );
    expect(await kindFor("res://secret_boss.gd")).toBe("");
  });

  test("the way it was used stays out of the answer for the AI", async () => {
    if (!editor) return;
    const answer = await editor.callTool("set_properties", {
      node_path: "SecretLabel",
      properties: { secret: 1 },
    });
    expect(answer.isError).toBe(true);
    expect(answer.text).not.toContain("no_such_property");
  });
});
