/**
 * Calls real AIs make that used to fail although it was clear what they meant: several edits that
 * need each other, unused fields filled in, spaces instead of tabs, copied line numbers.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { startTestEditor, type TestEditor, type ToolCallOutcome } from "../helpers/test-editor.ts";

setDefaultTimeout(60_000);

const PLAYER =
  'extends Node2D\n\nvar speed := 10\n\n\nfunc _ready() -> void:\n\tif speed > 5:\n\t\tprint("fast")\n\n\nfunc stop() -> void:\n\tspeed = 0\n';

let editor: TestEditor | null = null;
let scriptCount = 0;

beforeAll(async () => {
  editor = await startTestEditor();
}, 300_000);

afterAll(async () => {
  await editor?.stop();
}, 30_000);

/** Writes a new script, runs edit_script on it and returns the answer and the file afterwards. */
async function edit(
  testEditor: TestEditor,
  fields: Record<string, unknown>,
  content = PLAYER,
): Promise<{ outcome: ToolCallOutcome; source: string }> {
  scriptCount += 1;
  const name = `edited_${scriptCount}.gd`;
  await testEditor.callTool("create_script", { path: `res://${name}`, content });
  const outcome = await testEditor.callTool("edit_script", { path: `res://${name}`, ...fields });
  return { outcome, source: await Bun.file(join(testEditor.projectPath, name)).text() };
}

describe("edit_script with several changes", () => {
  test("edits are made together and checked once", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      edits: [
        { old_text: "\tif speed > 5:", new_text: "\t_load_volume()\n\tif speed > 5:" },
        {
          old_text: "func stop() -> void:",
          new_text: "func _load_volume() -> void:\n\tpass\n\n\nfunc stop() -> void:",
        },
      ],
    });
    expect(outcome.text).toContain('"valid":true');
    expect(outcome.isError).toBe(false);
    expect(source).toContain("\t_load_volume()\n");
    expect(source).toContain("func _load_volume() -> void:\n\tpass\n");
  });

  test("when one edit does not fit, none is made", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      edits: [
        { old_text: "speed := 10", new_text: "speed := 20" },
        { old_text: "func fly_away_home():", new_text: "func fly():" },
      ],
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("edits[1]");
    expect(source).toBe(PLAYER);
  });

  test("a call of a function that is not there yet points to edits", async () => {
    if (!editor) return;
    const { outcome } = await edit(editor, {
      old_text: "\tif speed > 5:",
      new_text: "\t_load_volume()\n\tif speed > 5:",
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("one edit_script call with edits");
  });
});

describe("edit_script with unused fields filled in", () => {
  test("empty texts and zero lines next to content", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      content: "extends Node\n",
      old_text: "",
      new_text: "",
      start_line: 0,
      end_line: 0,
      edits: [],
    });
    expect(outcome.isError).toBe(false);
    expect(source).toBe("extends Node\n");
  });

  test("null for every unused field", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      old_text: "speed = 0",
      new_text: "speed = 1",
      start_line: null,
      end_line: null,
      content: null,
      replace_all: null,
    });
    expect(outcome.isError).toBe(false);
    expect(source).toContain("speed = 1");
  });

  test("an empty old_text next to a line range", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      start_line: "3",
      end_line: "3",
      new_text: "var speed := 30",
      old_text: "",
      content: "",
    });
    expect(outcome.isError).toBe(false);
    expect(source).toBe(PLAYER.replace("speed := 10", "speed := 30"));
  });

  test("empty content never empties the file when another field was meant", async () => {
    if (!editor) return;
    for (const fields of [
      { old_text: "", new_text: "x", content: "" },
      { old_text: "", content: "", start_line: 0 },
      { content: "", edits: [] },
    ]) {
      const { outcome, source } = await edit(editor, fields);
      expect(outcome.isError).toBe(true);
      expect(outcome.text).toContain("NOTHING_TO_EDIT");
      expect(source).toBe(PLAYER);
    }
  });
});

describe("edit_script with text that is almost the same", () => {
  test("spaces instead of tabs", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      old_text: '    if speed > 5:\n        print("fast")',
      new_text: '    if speed > 6:\n        print("faster")\n        stop()',
    });
    expect(outcome.isError).toBe(false);
    expect(outcome.text).toContain("adapted");
    expect(source).toBe(
      PLAYER.replace(
        '\tif speed > 5:\n\t\tprint("fast")',
        '\tif speed > 6:\n\t\tprint("faster")\n\t\tstop()',
      ),
    );
  });

  test("line numbers copied from read_script or another reader", async () => {
    if (!editor) return;
    for (const old_text of [
      "11\tfunc stop() -> void:\n12\t\tspeed = 0",
      "11: func stop() -> void:\n12: \tspeed = 0",
      "00011| func stop() -> void:\n00012| \tspeed = 0",
    ]) {
      const { outcome, source } = await edit(editor, {
        old_text,
        new_text: "func stop() -> void:\n\tspeed = 1",
      });
      expect(outcome.isError).toBe(false);
      expect(source).toBe(PLAYER.replace("speed = 0", "speed = 1"));
    }
  });

  test("spaces at the end of a line", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      old_text: "var speed := 10  \n\n",
      new_text: "var speed := 11\n\n",
    });
    expect(outcome.isError).toBe(false);
    expect(source).toBe(PLAYER.replace("speed := 10", "speed := 11"));
  });

  test("two places that are almost the same are not guessed", async () => {
    if (!editor) return;
    const twice =
      "extends Node\n\nfunc first():\n\tif true:\n\t\tpass\n\nfunc second():\n\tif true:\n\t\tpass\n";
    const { outcome, source } = await edit(
      editor,
      { old_text: "    if true:\n        pass", new_text: "    pass" },
      twice,
    );
    expect(outcome.isError).toBe(true);
    expect(source).toBe(twice);
  });

  test("text that is not there: the answer shows the closest lines", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      old_text: "func stop(now: bool) -> void:\n\tspeed = 0",
      new_text: "func stop():\n\tpass",
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("TEXT_NOT_FOUND");
    expect(outcome.text).toContain("11\\tfunc stop() -> void:");
    expect(source).toBe(PLAYER);
  });

  test("an edit that was already made says so", async () => {
    if (!editor) return;
    const { outcome } = await edit(editor, {
      old_text: "\tspeed = 99",
      new_text: "func stop() -> void:\n\tspeed = 0",
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("already");
  });

  test("new lines written with spaces get the tabs of the file", async () => {
    if (!editor) return;
    const { outcome, source } = await edit(editor, {
      old_text: "func stop() -> void:",
      new_text: "func jump() -> void:\n    if speed > 1:\n        speed = 2\n\n\nfunc stop() -> void:",
    });
    expect(outcome.isError).toBe(false);
    expect(source).toContain("func jump() -> void:\n\tif speed > 1:\n\t\tspeed = 2\n");
  });
});
