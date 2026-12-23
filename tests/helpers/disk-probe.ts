/** For tests that do not believe a tool's answer: they look at the file on disk or at the scene itself. */
import { join } from "node:path";
import { ALL_TOOLSETS } from "../../server/src/tools/toolsets.ts";
import { startTestEditor, type TestEditor, type ToolCallOutcome } from "./test-editor.ts";

export interface Probe {
  editor: TestEditor;
  /** Calls a tool and throws when it answers with an error. */
  ok(name: string, toolArguments?: Record<string, unknown>): Promise<ToolCallOutcome>;
  call(name: string, toolArguments?: Record<string, unknown>): Promise<ToolCallOutcome>;
  /** Runs GDScript in the editor and returns its result. */
  run<Result = unknown>(code: string): Promise<Result>;
  undo(): Promise<void>;
  redo(): Promise<void>;
  disk(path: string): Promise<string>;
  /** Tree of the scene file as Godot reads it fresh from disk: "path" list. */
  nodesOnDisk(path: string): Promise<string[]>;
}

export async function startProbe(
  prepareProject?: (projectPath: string) => Promise<void>,
): Promise<Probe | null> {
  const editor = await startTestEditor({
    initialToolsets: ALL_TOOLSETS.map((toolset) => toolset.name),
    prepareProject,
  });
  if (!editor) return null;
  const call: Probe["call"] = (name, toolArguments = {}) => editor.callTool(name, toolArguments);
  const ok: Probe["ok"] = async (name, toolArguments = {}) => {
    const outcome = await call(name, toolArguments);
    if (outcome.isError) throw new Error(`${name} failed: ${outcome.text}`);
    return outcome;
  };
  const run: Probe["run"] = async <Result>(code: string) => {
    const outcome = await ok("execute_editor_script", { code });
    return (JSON.parse(outcome.texts[0] ?? "{}") as { result: Result }).result;
  };
  return {
    editor,
    call,
    ok,
    run,
    async undo() {
      await run("undo_redo.get_history_undo_redo(undo_redo.get_object_history_id(scene_root)).undo()");
    },
    async redo() {
      await run("undo_redo.get_history_undo_redo(undo_redo.get_object_history_id(scene_root)).redo()");
    },
    disk: (path) => Bun.file(join(editor.projectPath, path.replace("res://", ""))).text(),
    nodesOnDisk: (path) =>
      run<string[]>(`
var fresh = ResourceLoader.load("${path}", "", ResourceLoader.CACHE_MODE_IGNORE_DEEP).instantiate()
var found = []
for node in fresh.find_children("*", "", true, false):
	found.append(str(fresh.get_path_to(node)))
fresh.free()
return found`),
  };
}
