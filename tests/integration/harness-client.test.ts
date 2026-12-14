/** The addon's HarnessClient starts the harness host, talks to it over pipes and stops it, inside a real editor. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

let editor: TestEditor | null = null;
const serverEntryPoint = join(import.meta.dir, "..", "..", "server", "src", "main.ts").replaceAll("\\", "/");
const bunPath = process.execPath.replaceAll("\\", "/");

beforeAll(async () => {
  editor = await startTestEditor();
}, 240_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

describe("harness client in the editor", () => {
  test("starts the host, hears it is ready, gets a problem report and shuts it down", async () => {
    if (!editor) return;
    const code = `
const HarnessClient := preload("res://addons/godot_wingman/harness/harness_client.gd")
var client := HarnessClient.new()
var log: Array = []
client.host_ready.connect(func(protocol: int) -> void: log.append("ready %d" % protocol))
client.problem_reported.connect(func(conversation_id: String, message: String) -> void: log.append("problem %s: %s" % [conversation_id, message]))
var start_error := client.start("${bunPath}", PackedStringArray(["${serverEntryPoint}", "harness-host"]))
if start_error != OK:
	return "start failed: %d" % start_error
client.start_conversation("c1", "nonexistent", "res://")
for attempt in range(200):
	client.poll()
	if log.size() >= 2:
		break
	OS.delay_msec(50)
var was_running := client.is_running()
client.shut_down()
return {"log": log, "was_running": was_running, "running_after": client.is_running()}
`;
    const outcome = await editor.callTool("execute_editor_script", { code });
    expect(outcome.isError).toBe(false);
    const result = JSON.parse(outcome.texts[0] ?? "{}") as {
      result: { log: string[]; was_running: boolean; running_after: boolean };
    };
    expect(result.result.log).toContain("ready 1");
    expect(result.result.log.some((entry) => entry.startsWith("problem c1"))).toBe(true);
    expect(result.result.was_running).toBe(true);
    expect(result.result.running_after).toBe(false);
  }, 90_000);
});
