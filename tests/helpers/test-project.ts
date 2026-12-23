/** One editor with a fresh project for all tests of a describe block, with every tool switched on. */
import { afterAll, beforeAll, expect } from "bun:test";
import { join } from "node:path";
import { ALL_TOOLSETS } from "../../server/src/tools/toolsets.ts";
import { startTestEditor, type TestEditor } from "./test-editor.ts";

export function useTestProject(prepareProject?: (projectPath: string) => Promise<void>) {
  let testEditor: TestEditor;
  const previousApplicationData = process.env.APPDATA;
  beforeAll(async () => {
    const editor = await startTestEditor({
      initialToolsets: ALL_TOOLSETS.map((toolset) => toolset.name),
      prepareProject: async (projectPath) => {
        // The editor keeps its settings here, so a test never changes those of the person.
        if (process.platform === "win32") {
          const applicationData = join(projectPath, "..", "appdata");
          await Bun.write(join(applicationData, ".test"), "");
          process.env.APPDATA = applicationData;
        }
        await prepareProject?.(projectPath);
      },
    });
    if (!editor) {
      throw new Error("These tests need Godot.");
    }
    testEditor = editor;
  }, 80_000);
  afterAll(async () => {
    try {
      await testEditor?.callTool("stop_game");
      await testEditor?.stop();
    } finally {
      if (previousApplicationData !== undefined) {
        process.env.APPDATA = previousApplicationData;
      }
    }
  }, 30_000);

  /** Calls a tool that must work, and returns its first text. */
  async function ok(name: string, toolArguments: Record<string, unknown> = {}): Promise<string> {
    const outcome = await testEditor.callTool(name, toolArguments);
    if (outcome.isError) {
      throw new Error(`${name}: ${outcome.text}`);
    }
    return outcome.texts[0] ?? outcome.text;
  }
  async function json(name: string, toolArguments: Record<string, unknown> = {}) {
    return JSON.parse(await ok(name, toolArguments));
  }
  async function runInEditor(code: string) {
    return (await json("execute_editor_script", { code })).result;
  }
  async function runInGame(code: string) {
    return (await json("execute_game_script", { code })).result;
  }
  async function undo(): Promise<void> {
    expect(
      await runInEditor(
        "return undo_redo.get_history_undo_redo(undo_redo.get_object_history_id(scene_root)).undo()",
      ),
    ).toBe(true);
  }
  return { ok, json, runInEditor, runInGame, undo, editor: () => testEditor };
}
