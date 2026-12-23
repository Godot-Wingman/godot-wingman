/**
 * The checkpoints behind "Go back" (addon/addons/godot_wingman/session/checkpoint_store.gd):
 * they must stay fast in big projects and never lose a file.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdir, readdir, rm, utimes } from "node:fs/promises";
import { join } from "node:path";
import { startTestEditor, type TestEditor } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

const EXTRA_FILE_COUNT = 300;
/** Bigger than what a checkpoint copies (2 MB). */
const BIG_CONTENT = "x".repeat(3 * 1024 * 1024);

let editor: TestEditor | null = null;

beforeAll(async () => {
  editor = await startTestEditor({
    initialToolsets: ["core", "filesystem"],
    prepareProject: async (projectPath) => {
      await mkdir(join(projectPath, "many"), { recursive: true });
      for (let index = 0; index < EXTRA_FILE_COUNT; index++) {
        await Bun.write(join(projectPath, "many", `data_${index}.json`), `{"index": ${index}}`);
      }
      await Bun.write(join(projectPath, "big.txt"), BIG_CONTENT);
    },
  });
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

interface GoBackOutcome {
  changed: string[];
  removed: string[];
  failed: string[];
}

/** Makes a change through a tool, so that a checkpoint is taken, and returns the step's id. */
async function makeStep(testEditor: TestEditor, path: string): Promise<number> {
  const outcome = await testEditor.callTool("write_file", { path, content: "a step" });
  expect(outcome.isError).toBe(false);
  const state = await testEditor.requestEditor<{ activity: { id: number; tool: string }[] }>(
    "get_session_state",
  );
  return state.activity.filter((entry) => entry.tool === "write_file").at(-1)?.id ?? -1;
}

function goBack(testEditor: TestEditor, activityId: number): Promise<GoBackOutcome> {
  return testEditor.requestEditor<GoBackOutcome>("go_back_to_before_step", { activity_id: activityId });
}

/** Writes a file behind the editor's back with a chosen modification time. */
async function writeAt(filePath: string, content: string, modifiedSeconds: number): Promise<void> {
  await Bun.write(filePath, content);
  await utimes(filePath, modifiedSeconds, modifiedSeconds);
}

function checkpointDirectory(testEditor: TestEditor): string {
  return join(testEditor.projectPath, ".wingman", "checkpoints");
}

describe("checkpoints", () => {
  test("do not write one file for every file of the project", async () => {
    if (!editor) return;
    await makeStep(editor, "res://steps/first.txt");
    const stored = await readdir(checkpointDirectory(editor), { recursive: true });
    expect(stored.length).toBeLessThan(10);
  });

  test("keep a file that was too big to copy and became small", async () => {
    if (!editor) return;
    const step = await makeStep(editor, "res://steps/big.txt");
    await Bun.write(join(editor.projectPath, "big.txt"), "small now");
    const outcome = await goBack(editor, step);
    expect(outcome.removed).not.toContain("res://big.txt");
    expect(await Bun.file(join(editor.projectPath, "big.txt")).text()).toBe("small now");
  });

  test("keep a file that is too big to copy and was added after the step", async () => {
    if (!editor) return;
    const step = await makeStep(editor, "res://steps/added_big.txt");
    await Bun.write(join(editor.projectPath, "added_big.txt"), BIG_CONTENT);
    const outcome = await goBack(editor, step);
    expect(outcome.removed).not.toContain("res://added_big.txt");
    expect(await Bun.file(join(editor.projectPath, "added_big.txt")).exists()).toBe(true);
  });

  test("bring back a file that changed twice within one second", async () => {
    if (!editor) return;
    const filePath = join(editor.projectPath, "twice.txt");
    const modifiedSeconds = Math.floor(Date.now() / 1000);
    await writeAt(filePath, "one", modifiedSeconds);
    await makeStep(editor, "res://steps/twice_a.txt");
    await writeAt(filePath, "two", modifiedSeconds);
    await Bun.sleep(3500);
    const step = await makeStep(editor, "res://steps/twice_b.txt");
    await Bun.write(filePath, "three");
    await goBack(editor, step);
    expect(await Bun.file(filePath).text()).toBe("two");
  });

  test("bring back files stored by different steps", async () => {
    if (!editor) return;
    const filePath = join(editor.projectPath, "versions.txt");
    await Bun.write(filePath, "version 1");
    const firstStep = await makeStep(editor, "res://steps/versions_a.txt");
    await Bun.write(filePath, "version 2");
    const secondStep = await makeStep(editor, "res://steps/versions_b.txt");
    await Bun.write(filePath, "version 3");
    await goBack(editor, secondStep);
    expect(await Bun.file(filePath).text()).toBe("version 2");
    await goBack(editor, firstStep);
    expect(await Bun.file(filePath).text()).toBe("version 1");
  });

  test("say which files they could not bring back, and leave those alone", async () => {
    if (!editor) return;
    const filePath = join(editor.projectPath, "lost.txt");
    await Bun.write(filePath, "old text");
    const step = await makeStep(editor, "res://steps/lost.txt");
    await Bun.write(filePath, "new text");
    // The stored file contents disappear; the lists of what each step had stay.
    const directory = checkpointDirectory(editor);
    for (const name of await readdir(directory, { recursive: true })) {
      if (!name.startsWith("list_")) {
        await rm(join(directory, name), { recursive: true, force: true });
      }
    }
    const outcome = await goBack(editor, step);
    expect(outcome.failed).toContain("res://lost.txt");
    expect(await Bun.file(filePath).text()).toBe("new text");
  });

  test("never go back to a step whose list of files is gone, and delete nothing", async () => {
    if (!editor) return;
    const step = await makeStep(editor, "res://steps/listless.txt");
    await makeStep(editor, "res://steps/one_more.txt");
    const directory = checkpointDirectory(editor);
    for (const name of await readdir(directory)) {
      if (name.startsWith("list_")) await rm(join(directory, name));
    }
    await expect(goBack(editor, step)).rejects.toThrow("no checkpoint");
    expect(await Bun.file(join(editor.projectPath, "player.gd")).exists()).toBe(true);
  });
});
