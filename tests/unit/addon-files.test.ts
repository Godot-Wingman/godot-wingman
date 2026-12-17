import { describe, expect, test } from "bun:test";
import { dirname, join, normalize, relative } from "node:path";
import { bundledAddonFiles } from "../../server/src/addon/addon-files.generated.ts";

const addonDirectory = join(import.meta.dir, "..", "..", "addon", "addons", "godot_wingman");

describe("addon files", () => {
  test("every script and resource the addon preloads exists in the addon", () => {
    const missing: string[] = [];
    for (const [filePath, content] of Object.entries(bundledAddonFiles)) {
      if (!filePath.endsWith(".gd")) {
        continue;
      }
      for (const match of content.matchAll(/preload\("([^"]+)"\)/g)) {
        const target = match[1] ?? "";
        const targetPath = target.startsWith("res://addons/godot_wingman/")
          ? target.slice("res://addons/godot_wingman/".length)
          : normalize(join(dirname(filePath), target)).replaceAll("\\", "/");
        if (!(targetPath in bundledAddonFiles)) {
          missing.push(`${filePath} preloads ${target}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  test("the bundle holds every file of the addon folder, so a new script is never left out of the install", async () => {
    const onDisk: string[] = [];
    for (const absolutePath of new Bun.Glob("**/*").scanSync({
      cwd: addonDirectory,
      absolute: true,
      dot: true,
    })) {
      const relativePath = relative(addonDirectory, absolutePath).replaceAll("\\", "/");
      if (!/\.(uid|import)$/.test(relativePath)) {
        onDisk.push(relativePath);
      }
    }
    expect(Object.keys(bundledAddonFiles).sort()).toEqual(onDisk.sort());
  });
});
