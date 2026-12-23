/**
 * Connecting when things are not as usual: every normal port is taken, or an editor
 * crashed and its process id now belongs to another program.
 */
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { EditorManager } from "../../server/src/godot/editor-manager.ts";
import { launchEditor } from "../../server/src/godot/launch-editor.ts";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(240_000);

let editor: TestEditor | null = null;
const occupiedPorts: { stop: (closeActive?: boolean) => void }[] = [];

afterAll(async () => {
  for (const occupied of occupiedPorts) {
    occupied.stop(true);
  }
  await editor?.stop();
}, 30_000);

test("an editor finds another port when all of the usual ones are taken", async () => {
  for (let port = 6550; port <= 6599; port++) {
    try {
      occupiedPorts.push(Bun.listen({ hostname: "127.0.0.1", port, socket: { data() {} } }));
    } catch {
      // Taken by something else already.
    }
  }
  editor = await startTestEditor();
  if (!editor) return;
  expect((await editor.callTool("get_editor_state")).isError).toBe(false);
});

test("a registry file left by a crashed editor is thrown away, even when its process id lives", async () => {
  if (!editor) return;
  const registryFolder = join(editor.homeDirectory, "editors");
  await mkdir(registryFolder, { recursive: true });
  const leftBehindProject = join(editor.homeDirectory, "..", "crashed-project");
  const registryFile = join(registryFolder, `${process.pid}.json`);
  const writeRegistryFile = () =>
    Bun.write(
      registryFile,
      JSON.stringify({
        process_id: process.pid,
        port: 1,
        token: "none",
        project_path: leftBehindProject,
        project_name: "Crashed",
        godot_version: "4.7.2",
        godot_executable: "godot",
        addon_version: "0.6.0",
        started_at_unix: 1,
      }),
    );

  await writeRegistryFile();
  const editors = new EditorManager();
  editors.selectProject(leftBehindProject);
  await expect(editors.request("ping")).rejects.toMatchObject({ code: "SELECTED_EDITOR_NOT_RUNNING" });
  expect(existsSync(registryFile)).toBe(false);

  // launch_editor must not answer "already running" for it.
  await writeRegistryFile();
  await Bun.write(join(leftBehindProject, "project.godot"), "config_version=5\n");
  await expect(
    launchEditor({
      projectPath: leftBehindProject,
      // Bun closes at once with these arguments, so no editor stays open after the test.
      godotExecutable: process.execPath,
      waitSeconds: 1,
    }),
  ).rejects.toThrow();
  expect(existsSync(registryFile)).toBe(false);
});
