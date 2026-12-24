/**
 * An older addon in an open editor: the AI hears about it without asking, and one call of
 * install_addon updates the files, restarts Godot and connects again.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync } from "node:fs";
import { chmod, rm } from "node:fs/promises";
import { join } from "node:path";
import { getBundledAddonVersion } from "../../server/src/addon/addon-installer.ts";
import {
  findRegistrationForProject,
  readEditorRegistrations,
} from "../../server/src/godot/editor-registry.ts";
import { parseJson, startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(240_000);

const OLD_VERSION = "0.0.1";
let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor({
    olderAddonVersion: OLD_VERSION,
    // The strictest typing a project can ask for: our own scripts must pass it too.
    prepareProject: async (projectPath) => {
      const projectFile = join(projectPath, "project.godot");
      const text = await Bun.file(projectFile).text();
      await Bun.write(projectFile, `${text}\n[debug]\n\ngdscript/warnings/untyped_declaration=2\n`);
    },
  });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

async function readRegistration(testEditor: TestEditor) {
  return findRegistrationForProject(await readEditorRegistrations(), testEditor.projectPath);
}

interface InstallAnswer {
  installed_version: string;
  editor: string;
  addon_version_running: string;
}

describe("updating an old addon", () => {
  test("the AI is told once, with the first answer from the editor", async () => {
    if (!editor) return;
    expect(editor.firstAnswerText).toContain(`addon in this project is version ${OLD_VERSION}`);
    expect(editor.firstAnswerText).toContain("install_addon");
    expect((await editor.callTool("get_editor_state")).text).not.toContain("addon in this project");
  });

  test("get_status and launch_editor say it too", async () => {
    if (!editor) return;
    expect((await editor.callTool("get_status")).text).toContain("is outdated: call install_addon");
    const launched = await editor.callTool("launch_editor", { project_path: editor.projectPath });
    expect(launched.text).toContain("is outdated: call install_addon");
  });

  test("the first change waits until the update was tried or the person said no", async () => {
    if (!editor) return;
    const code = "return 1 + 1";
    const first = await editor.callTool("execute_editor_script", { code });
    expect(first.isError).toBe(true);
    expect(first.text).toContain("Nothing was changed yet");
    expect(first.text).toContain("install_addon");
    expect((await editor.callTool("execute_editor_script", { code })).isError).toBe(true);
    const before = await readRegistration(editor);
    const declined = await editor.callTool("install_addon", {
      project_path: editor.projectPath,
      person_said_no: true,
    });
    expect(declined.isError).toBe(false);
    expect((await editor.callTool("execute_editor_script", { code })).isError).toBe(false);
    expect((await readRegistration(editor))?.processId).toBe(before?.processId);
  });

  test("nothing is written while a new scene was never saved", async () => {
    if (!editor) return;
    // Godot 4.5 has no way for a script to open a scene that was never saved.
    const canAddRoot = await editor.callTool("execute_editor_script", {
      code: 'return EditorInterface.has_method("add_root_node")',
    });
    if (!parseJson<{ result: boolean }>(canAddRoot).result) return;
    const before = await readRegistration(editor);
    await editor.callTool("execute_editor_script", {
      code: `EditorInterface.close_scene()
await tree.process_frame
var root := Node2D.new()
root.name = "NeverSaved"
EditorInterface.call("add_root_node", root)`,
    });
    const outcome = await editor.callTool("install_addon", { project_path: editor.projectPath });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("NeverSaved");
    expect((await readRegistration(editor))?.processId).toBe(before?.processId);
    expect(await Bun.file(join(editor.projectPath, "addons/godot_wingman/plugin.cfg")).text()).toContain(
      `version="${OLD_VERSION}"`,
    );
    await editor.callTool("execute_editor_script", {
      code: `EditorInterface.close_scene()
await tree.process_frame
EditorInterface.open_scene_from_path("res://main.tscn")
await tree.create_timer(0.5).timeout`,
    });
  });

  test("nothing is written while an open scene is write-protected", async () => {
    if (!editor) return;
    const sceneFile = join(editor.projectPath, "main.tscn");
    await chmod(sceneFile, 0o444);
    const outcome = await editor.callTool("install_addon", { project_path: editor.projectPath });
    await chmod(sceneFile, 0o644);
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("write-protected");
    expect((await readRegistration(editor))?.addonVersion).toBe(OLD_VERSION);
  });

  test("one call updates, saves open work, restarts Godot and connects again", async () => {
    if (!editor) return;
    const before = await readRegistration(editor);
    const change = await editor.callTool("execute_editor_script", {
      code: `var child := Node2D.new()
child.name = "NotSavedYet"
scene_root.add_child(child)
child.owner = scene_root
EditorInterface.mark_scene_as_unsaved()
return scene_root.scene_file_path`,
    });
    const scenePath = parseJson<{ result: string }>(change).result;

    // Another AI that works during the restart waits, and does not open the project twice.
    const otherAi = await editor.connectOtherAi("other-ai");
    await otherAi.callTool("get_editor_state");
    const update = editor.callTool("install_addon", { project_path: editor.projectPath });
    let isUpdateDone = false;
    void update.finally(() => {
      isUpdateDone = true;
    });
    while (!isUpdateDone && findRegistrationForProject(await readEditorRegistrations(), editor.projectPath)) {
      await Bun.sleep(20);
    }
    const [outcome, otherState, otherLaunch] = await Promise.all([
      update,
      otherAi.callTool("get_editor_state"),
      otherAi.callTool("launch_editor", { project_path: editor.projectPath, headless: true }),
    ]);
    expect(otherState.isError ? otherState.text : "").toBe("");
    expect(otherLaunch.text).toContain("already running");
    expect(outcome.isError ? outcome.text : "").toBe("");
    const answer = parseJson<InstallAnswer>(outcome);
    expect(answer.installed_version).toBe(getBundledAddonVersion());
    expect(answer.addon_version_running).toBe(getBundledAddonVersion());
    expect(answer.editor).toContain("restarted");

    const after = await readRegistration(editor);
    expect(after?.processId).not.toBe(before?.processId);
    expect(after?.addonVersion).toBe(getBundledAddonVersion());
    expect(after?.headless).toBe(true);
    expect(await Bun.file(join(editor.projectPath, scenePath.replace("res://", ""))).text()).toContain(
      "NotSavedYet",
    );
    const state = await editor.callTool("get_editor_state");
    expect(state.isError).toBe(false);
    expect(state.text).not.toContain("addon in this project");
  });

  test("a project that is open in another editor is not touched", async () => {
    if (!editor) return;
    const otherProject = join(editor.homeDirectory, "..", "other-project");
    await Bun.write(join(otherProject, "project.godot"), "config_version=5\n");
    const registryFile = join(editor.homeDirectory, "editors", `${process.pid}.json`);
    await Bun.write(
      registryFile,
      JSON.stringify({
        process_id: process.pid,
        port: 1,
        token: "none",
        project_path: otherProject,
        project_name: "Other",
        godot_version: "4.7.2",
        godot_executable: "godot",
        addon_version: OLD_VERSION,
        started_at_unix: 1,
      }),
    );
    await editor.callTool("select_editor", { project_path: editor.projectPath });
    const outcome = await editor.callTool("install_addon", { project_path: otherProject });
    await rm(registryFile, { force: true });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("select_editor");
    expect(existsSync(join(otherProject, "addons"))).toBe(false);
  });

  test("an addon that is already new does not restart Godot", async () => {
    if (!editor) return;
    const before = await readRegistration(editor);
    const outcome = await editor.callTool("install_addon", { project_path: editor.projectPath });
    expect(parseJson<InstallAnswer>(outcome).editor).toContain("no restart needed");
    expect((await readRegistration(editor))?.processId).toBe(before?.processId);
  });
});
