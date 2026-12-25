import { expect, test } from "bun:test";
import { drawBadge } from "../../scripts/draw-badges.ts";

test("a badge says its label and value", () => {
  expect(drawBadge("release", "0.6.2", "dark")).toContain('aria-label="Release 0.6.2"');
});

test("failing tests are red, passing tests are green", () => {
  expect(drawBadge("tests", "failing", "dark")).toContain("#ff7085");
  expect(drawBadge("tests", "passing", "dark")).not.toContain("#ff7085");
});

test("a badge without a value or with an unknown name is an error, not an empty picture", () => {
  expect(() => drawBadge("release", "", "dark")).toThrow("no value");
  expect(() => drawBadge("stars", "5", "dark")).toThrow("Unknown badge");
  expect(() => drawBadge("release", "0.6.2~", "dark")).toThrow("no outline");
});
