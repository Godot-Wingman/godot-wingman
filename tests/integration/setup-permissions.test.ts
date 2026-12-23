/**
 * The tools that install, create and update ask the person in the editor, like other
 * changes; an update asks even with full access.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  findRegistrationForProject,
  readEditorRegistrations,
} from "../../server/src/godot/editor-registry.ts";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(180_000);

let editor: TestEditor | null = null;
let temporaryRoot = "";

beforeAll(async () => {
  temporaryRoot = await mkdtemp(join(tmpdir(), "godot-wingman-setup-"));
  editor = await startTestEditor({ confirmationTimeoutSeconds: 2 });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
  await rm(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {});
}, 30_000);

async function setMode(testEditor: TestEditor, mode: string): Promise<void> {
  await testEditor.requestEditor("set_editor_permission_mode", { mode });
}

async function makeEmptyProject(name: string): Promise<string> {
  const projectPath = join(temporaryRoot, name);
  await mkdir(projectPath, { recursive: true });
  await Bun.write(join(projectPath, "project.godot"), "config_version=5\n");
  return projectPath;
}

describe("setup tools in the editor", () => {
  test("an update asks the person even with full access", async () => {
    if (!editor) return;
    const outcome = await editor.callTool("update_godot_wingman");
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("Nobody answered");
  });

  test("an AI set to read-only in the panel cannot install the addon", async () => {
    if (!editor) return;
    const projectPath = await makeEmptyProject("read-only-target");
    await setMode(editor, "read-only");
    const outcome = await editor.callTool("install_addon", { project_path: projectPath });
    await setMode(editor, "full");
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("read-only");
    expect(existsSync(join(projectPath, "addons"))).toBe(false);
  });

  test("Ask first asks before a new project is made", async () => {
    if (!editor) return;
    const projectPath = join(temporaryRoot, "asked-project");
    await setMode(editor, "confirm");
    const outcome = await editor.callTool("create_project", {
      project_path: projectPath,
      open_editor: false,
    });
    await setMode(editor, "full");
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("Nobody answered");
    expect(existsSync(join(projectPath, "project.godot"))).toBe(false);
  });

  test("the step is finished in the editor that allowed it, also when another one opens", async () => {
    if (!editor) return;
    const projectPath = join(temporaryRoot, "opened-project");
    const outcome = await editor.callTool("create_project", { project_path: projectPath, headless: true });
    const registration = findRegistrationForProject(await readEditorRegistrations(), projectPath);
    try {
      expect(outcome.isError).toBe(false);
      await editor.callTool("select_editor", { project_path: editor.projectPath });
      const state = await editor.requestEditor<{ activity: { tool: string; status: string }[] }>(
        "get_session_state",
      );
      expect(state.activity.filter((entry) => entry.tool === "create_project").at(-1)?.status).toBe("done");
    } finally {
      if (registration) {
        process.kill(registration.processId);
        await Bun.sleep(1000);
      }
    }
  });
});
