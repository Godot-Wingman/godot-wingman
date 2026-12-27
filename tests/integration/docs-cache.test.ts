/** Questions about Godot classes that come at the same time, before the documentation was ever read. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ApiDocumentation } from "../../server/src/docs/api-documentation.ts";
import {
  findBestGodotExecutable,
  getConsoleVariant,
  readGodotVersion,
} from "../../server/src/godot/find-godot-executable.ts";
import { HOME_OVERRIDE_ENVIRONMENT_VARIABLE } from "../../server/src/product.ts";

let homeDirectory = "";
const homeBefore = process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE];

beforeAll(async () => {
  homeDirectory = await mkdtemp(join(tmpdir(), "godot-wingman-docs-"));
  process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE] = homeDirectory;
});

afterAll(async () => {
  if (homeBefore === undefined) {
    delete process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE];
  } else {
    process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE] = homeBefore;
  }
  await rm(homeDirectory, { recursive: true, force: true });
});

test("several questions at once, also from two servers, all get an answer", async () => {
  const godot = await findBestGodotExecutable();
  if (!godot) return;
  const executable = getConsoleVariant(godot.path);
  let searchCount = 0;
  const findGodot = async () => {
    searchCount += 1;
    return { executable, version: await readGodotVersion(executable) };
  };
  const first = new ApiDocumentation(findGodot);
  const second = new ApiDocumentation(findGodot);
  const answers = await Promise.all([
    first.getClassDocs("Control"),
    first.getClassDocs("Node2D"),
    first.search("rotate"),
    second.getClassDocs("Label"),
    second.getClassDocs("Button"),
  ]);
  expect(answers.every((answer) => answer !== null && answer.length > 0)).toBe(true);
  expect(searchCount).toBe(2);
  // Nothing half written stays behind.
  expect(
    (await readdir(join(homeDirectory, "cache", "api"))).filter((name) => !name.endsWith(".json")),
  ).toEqual([]);
}, 120_000);
