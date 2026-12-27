/** What an AI sends is read the way it was meant, and nothing else about the tools changes. */
import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { readForgivingly } from "../../server/src/mcp/forgiving-input.ts";

const shape = {
  path: z.string(),
  line: z.number().int().min(1).optional(),
  overwrite: z.boolean().optional().describe("..."),
  names: z.array(z.string()).optional(),
  properties: z.record(z.string(), z.unknown()).optional(),
};

describe("readForgivingly", () => {
  test("null for an optional field means it was not given", () => {
    expect(readForgivingly({ path: "a", line: null, names: null }, shape)).toEqual({ path: "a" });
  });

  test("an empty optional text means it was not given, except for pieces of code", () => {
    const fields = {
      parent: z.string().optional(),
      new_text: z.string().optional(),
      script_path: z.string(),
    };
    expect(readForgivingly({ parent: "", new_text: "", script_path: "" }, fields)).toEqual({
      new_text: "",
      script_path: "",
    });
  });

  test("an empty text stays where it means something", () => {
    const fields = { text: z.string().optional(), export_path: z.string().optional() };
    expect(readForgivingly({ text: "", export_path: "" }, fields)).toEqual({ text: "", export_path: "" });
  });

  test("null for a needed field stays, so it is refused", () => {
    expect(readForgivingly({ path: null }, shape)).toEqual({ path: null });
  });

  test("null inside an object stays: it empties a property", () => {
    expect(readForgivingly({ path: "a", properties: { texture: null } }, shape)).toEqual({
      path: "a",
      properties: { texture: null },
    });
  });

  test("numbers, yes/no, lists and objects written as text", () => {
    expect(
      readForgivingly(
        { path: "12", line: "3", overwrite: "true", names: '["a"]', properties: '{"speed": 4}' },
        shape,
      ),
    ).toEqual({ path: "12", line: 3, overwrite: true, names: ["a"], properties: { speed: 4 } });
  });

  test("text that is nothing of that kind stays as it is", () => {
    const input = { path: "a", line: "three", overwrite: "maybe", names: "a, b", properties: "{broken" };
    expect(readForgivingly(input, shape)).toEqual(input);
  });

  test("unknown fields stay, so they are still refused", () => {
    expect(readForgivingly({ path: "a", file: null }, shape)).toEqual({ path: "a", file: null });
  });
});
