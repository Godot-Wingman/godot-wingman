/**
 * Restarts a running Godot editor so that it loads an updated addon.
 *
 * The addon in that editor can be any older version, so everything here goes through
 * "execute_script", which every version has.
 */
import type { EditorConnection } from "./editor-connection.ts";
import { type EditorRegistration, isProcessAlive } from "./editor-registry.ts";
import { launchEditor, waitForEditorRegistration } from "./launch-editor.ts";
import { clearRestarting, markRestarting } from "./restart-marker.ts";

const RESTART_WAIT_SECONDS = 180;
const CLOSE_WAIT_SECONDS = 40;

/**
 * Saves everything. save_scene also saves shaders and other open resources, which
 * save_all_scenes leaves out when no scene changed. Not restart_editor(true): with unsaved
 * scenes, Godot 4.7 hangs in it.
 */
const SAVE_ALL_CODE = `	EditorInterface.save_all_scenes()
	var script_editor: ScriptEditor = EditorInterface.get_script_editor()
	if script_editor.has_method("save_all_scripts"):
		script_editor.call("save_all_scripts")
	var edited_root: Node = EditorInterface.get_edited_scene_root()
	if edited_root != null and edited_root.scene_file_path != "":
		EditorInterface.save_scene()`;

/**
 * Saves open scenes and scripts. Returns why the editor cannot restart now, or null when
 * nothing would be lost. Nothing is saved while the game runs, another AI is in the middle of
 * a change, or a new scene has no file.
 */
export async function prepareRestart(editor: EditorConnection): Promise<string | null> {
  const busyAi = await findOtherBusyAi(editor);
  if (busyAi !== null) {
    return `${busyAi} is changing something in this editor right now. Wait a moment, then call install_addon again.`;
  }
  const state = await runInEditor<{ playing: boolean; never_saved: string[]; write_protected: string[] }>(
    editor,
    `	var never_saved: Array[String] = []
	var roots: Array = []
	if EditorInterface.has_method("get_open_scene_roots"):
		roots = Array(EditorInterface.call("get_open_scene_roots"))
	elif EditorInterface.get_edited_scene_root() != null:
		roots = [EditorInterface.get_edited_scene_root()]
	for root: Variant in roots:
		if is_instance_valid(root) and (root as Node).scene_file_path == "":
			never_saved.append(String((root as Node).name))
	# Godot calls a scene saved also when it could not write the file, so look before.
	var write_protected: Array[String] = []
	for scene_path: String in EditorInterface.get_open_scenes():
		if FileAccess.file_exists(scene_path) and FileAccess.open(scene_path, FileAccess.READ_WRITE) == null:
			write_protected.append(scene_path)
	return {"playing": EditorInterface.is_playing_scene(), "never_saved": never_saved, "write_protected": write_protected}`,
  );
  if (state.result.playing) {
    return "The game is running. Stop it first (stop_game), then call install_addon again.";
  }
  if (state.result.never_saved.length > 0) {
    return `These new scenes were never saved and would be lost: ${state.result.never_saved.join(", ")}. Save them with a file name or close them (ask the person), then call install_addon again.`;
  }
  if (state.result.write_protected.length > 0) {
    return `These open scenes are write-protected, so changes in them would be lost: ${state.result.write_protected.join(", ")}. Close them or make them writable (ask the person), then call install_addon again.`;
  }

  const saving = await runInEditor<string[]>(
    editor,
    `${SAVE_ALL_CODE}
	await tree.create_timer(0.5).timeout
	var unsaved: Array = []
	if EditorInterface.has_method("get_unsaved_scenes"):
		unsaved.append_array(Array(EditorInterface.call("get_unsaved_scenes")))
	if script_editor.has_method("get_unsaved_files"):
		unsaved.append_array(Array(script_editor.call("get_unsaved_files")))
	else:
		for open_editor: ScriptEditorBase in script_editor.get_open_script_editors():
			var text_edit: TextEdit = open_editor.get_base_editor() as TextEdit
			if text_edit != null and text_edit.get_version() != text_edit.get_saved_version():
				unsaved.append("a file in the script editor")
	return unsaved`,
  );
  // Errors of other plugins must not stop the update, so only those about writing files count.
  const saveErrors = (saving.errors_and_warnings ?? []).filter(
    (entry) => entry.level !== "warning" && /sav|writ|open file/i.test(entry.message),
  );
  const problems = [...saving.result, ...saveErrors.map((entry) => entry.message)];
  return problems.length > 0
    ? `These could not be saved: ${problems.join(", ")}. Ask the person to save their work, then call install_addon again.`
    : null;
}

/** Name of another AI whose change is running or waits for approval, or null. */
async function findOtherBusyAi(editor: EditorConnection): Promise<string | null> {
  const state = await editor
    .request<{ activity?: { tool?: string; client?: string; status?: string }[] }>("get_session_state")
    .catch(() => null);
  const busyStep = state?.activity?.find(
    (step) =>
      step.tool !== "install_addon" && (step.status === "running" || step.status === "waiting for approval"),
  );
  return busyStep ? (busyStep.client ?? "Another AI") : null;
}

/** "blocked": the old editor did not close, probably because it shows a question. */
export type RestartOutcome = EditorRegistration | "blocked" | "too slow";

/** Restarts an editor that prepareRestart said is ready. */
export async function restartEditor(
  editor: EditorConnection,
  registration: EditorRegistration,
): Promise<RestartOutcome> {
  const { projectPath, processId } = registration;
  await markRestarting(projectPath);
  // Godot's own restart forgets --headless and would open a window.
  await saveAndRunLater(
    editor,
    registration.headless ? "scene_tree.quit()" : "EditorInterface.restart_editor(false)",
  );
  if (!(await waitUntilClosed(processId))) {
    await clearRestarting(projectPath);
    return "blocked";
  }
  if (!registration.headless) {
    const restartedEditor = await waitForEditorRegistration(projectPath, RESTART_WAIT_SECONDS, processId);
    if (!restartedEditor) {
      // The marker stays until it runs out: Godot may still be importing.
      return "too slow";
    }
    await clearRestarting(projectPath);
    return restartedEditor;
  }
  const launched = await launchEditor({
    isRestart: true,
    projectPath,
    godotExecutable: registration.godotExecutable,
    headless: true,
    waitSeconds: RESTART_WAIT_SECONDS,
  }).finally(() => clearRestarting(projectPath));
  return launched.registration;
}

interface ScriptAnswer<Result> {
  result: Result;
  errors_and_warnings?: { level: string; message: string }[];
}

/** A project can turn these into errors, and older addons then refuse our scripts too. */
const IGNORE_STRICT_TYPING =
  '@warning_ignore_start("untyped_declaration", "inferred_declaration", "unsafe_property_access", "unsafe_method_access", "unsafe_cast", "unsafe_call_argument", "return_value_discarded", "unused_variable")';

/** Runs the body of a function, also in a project with the strictest typing. */
function runInEditor<Result>(editor: EditorConnection, body: string): Promise<ScriptAnswer<Result>> {
  return editor.request<ScriptAnswer<Result>>("execute_script", {
    code: `${IGNORE_STRICT_TYPING}\nfunc run() -> Variant:\n${body}`,
  });
}

/**
 * A moment later, so that the editor can still answer this request. What the person changed
 * since prepareRestart is saved first. Only then: closing right after a save hangs Godot.
 */
async function saveAndRunLater(editor: EditorConnection, statement: string): Promise<void> {
  await runInEditor(
    editor,
    `	var scene_tree: SceneTree = tree
	scene_tree.create_timer(0.3).timeout.connect(func() -> void:
		var script_editor: ScriptEditor = EditorInterface.get_script_editor()
		var has_new_changes: bool = false
		if EditorInterface.has_method("get_unsaved_scenes"):
			has_new_changes = not Array(EditorInterface.call("get_unsaved_scenes")).is_empty()
		if script_editor.has_method("get_unsaved_files"):
			has_new_changes = has_new_changes or not Array(script_editor.call("get_unsaved_files")).is_empty()
		if has_new_changes:
			EditorInterface.save_all_scenes()
			if script_editor.has_method("save_all_scripts"):
				script_editor.call("save_all_scripts")
			await scene_tree.create_timer(1.0).timeout
		${statement})
	return true`,
  );
}

async function waitUntilClosed(processId: number): Promise<boolean> {
  const deadline = Date.now() + CLOSE_WAIT_SECONDS * 1000;
  while (isProcessAlive(processId)) {
    if (Date.now() > deadline) {
      return false;
    }
    await Bun.sleep(250);
  }
  return true;
}
