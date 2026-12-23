import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { INPUT_TOOLS } from "../../server/src/tools/playtesting/playtesting-tools.ts";

const addonDirectory = join(import.meta.dir, "..", "..", "addon", "addons", "godot_wingman");

/**
 * These answer the addon or the server itself, not an AI's tool call, and a broken one must
 * answer empty: an authorization without "allowed" is a refusal.
 */
const ANSWERS_THAT_STAY_DICTIONARIES = [
  "_ping",
  "_confirm_action",
  "_authorize_tool_call",
  "_finish_tool_call",
  "_get_session_state",
  "_get_connection_settings",
  "_get_caller",
];

describe("tool descriptions", () => {
  test("the input_sequence example can be copied as it is", () => {
    const tool = INPUT_TOOLS.find((candidate) => candidate.name === "input_sequence");
    const example = /Example [^:]*: (\[.*\])/.exec(tool?.description ?? "")?.[1] ?? "";
    expect(() => JSON.parse(example)).not.toThrow();
  });
});

describe("request handlers", () => {
  test("return Variant, so a script error gives null and is reported", async () => {
    const typedHandlers: string[] = [];
    let handlerCount = 0;
    const files = [...new Bun.Glob("handlers/*.gd").scanSync(addonDirectory), "runtime/game_bridge.gd"];
    for (const file of files) {
      const source = await Bun.file(join(addonDirectory, file)).text();
      // `register_method("name", _handler)` in the editor, a table of them in the game.
      const registrations = file.startsWith("runtime")
        ? (/_handlers_by_method = \{[^}]*\}/.exec(source)?.[0] ?? "").matchAll(/"\w+": (_\w+)/g)
        : source.matchAll(/register_method\("\w+", (_\w+)/g);
      for (const [, handler = ""] of registrations) {
        handlerCount++;
        const returnType = new RegExp(`^func ${handler}\\(.*\\) -> (\\w+):`, "m").exec(source)?.[1];
        if (returnType !== "Variant" && !ANSWERS_THAT_STAY_DICTIONARIES.includes(handler)) {
          typedHandlers.push(`${file}: ${handler} -> ${returnType}`);
        }
      }
    }
    expect(handlerCount).toBeGreaterThan(100);
    expect(typedHandlers).toEqual([]);
  });
});
