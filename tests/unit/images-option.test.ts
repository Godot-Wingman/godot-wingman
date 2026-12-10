import { expect, test } from "bun:test";
import { parseImagesOption } from "../../server/src/mcp/images-option.ts";

test("pictures are sent when --images and GODOT_WINGMAN_IMAGES are not set", () => {
  expect(parseImagesOption(undefined)).toBe(true);
});

test("on, true, yes and 1 keep the pictures, in any case and with spaces", () => {
  for (const value of ["on", "TRUE", " Yes ", "1"]) {
    expect(parseImagesOption(value)).toBe(true);
  }
});

test("off, false, no and 0 turn the pictures off", () => {
  for (const value of ["off", "FALSE", " No ", "0"]) {
    expect(parseImagesOption(value)).toBe(false);
  }
});

test("an unknown value is refused with a clear message instead of being guessed", () => {
  expect(() => parseImagesOption("maybe")).toThrow("Use on or off");
});
