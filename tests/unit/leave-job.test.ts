import { expect, test } from "bun:test";
import { quoteWindowsArgument } from "../../server/src/godot/leave-job.ts";

test("arguments keep spaces, quotes and a backslash at the end", () => {
  expect(quoteWindowsArgument("C:\\My Games\\space")).toBe('"C:\\My Games\\space"');
  expect(quoteWindowsArgument("C:\\My Games\\")).toBe('"C:\\My Games\\\\"');
  expect(quoteWindowsArgument('say "hi"')).toBe('"say \\"hi\\""');
});
