import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getAddonDirectory,
  getBundledAddonVersion,
  installAddon,
} from "../../server/src/addon/addon-installer.ts";

let projectPath: string;

beforeEach(async () => {
  projectPath = await mkdtemp(join(tmpdir(), "wingman-installer-test-"));
  await Bun.write(
    join(projectPath, "project.godot"),
    'config_version=5\n\n[application]\nconfig/name="Test"\n',
  );
});

afterEach(async () => {
  await rm(projectPath, { recursive: true, force: true });
});

async function writeInstalledPluginConfig(version: string): Promise<void> {
  await Bun.write(
    join(getAddonDirectory(projectPath), "plugin.cfg"),
    `[plugin]\nname="Godot Wingman"\nversion="${version}"\n`,
  );
}

describe("installing the addon", () => {
  test("installs into a project that has no addon", async () => {
    const result = await installAddon(projectPath);
    expect(result.outcome).toBe("installed");
    expect(result.installedVersion).toBe(getBundledAddonVersion());
    expect(result.filesWritten).toBeGreaterThan(0);
  });

  test("updates an older addon", async () => {
    await writeInstalledPluginConfig("0.0.1");
    const result = await installAddon(projectPath);
    expect(result.outcome).toBe("installed");
    expect(result.previousVersion).toBe("0.0.1");
    expect(result.installedVersion).toBe(getBundledAddonVersion());
  });

  test("never downgrades a newer addon", async () => {
    await writeInstalledPluginConfig("99.0.0");
    const result = await installAddon(projectPath);
    expect(result.outcome).toBe("kept-newer-version");
    expect(result.installedVersion).toBe("99.0.0");
    expect(result.filesWritten).toBe(0);
    expect(await Bun.file(join(getAddonDirectory(projectPath), "plugin.cfg")).text()).toContain(
      'version="99.0.0"',
    );
    expect(await Bun.file(join(getAddonDirectory(projectPath), "plugin.gd")).exists()).toBe(false);
  });

  test("leaves an addon folder that is a link alone", async () => {
    const linkedSource = await mkdtemp(join(tmpdir(), "wingman-linked-addon-"));
    try {
      await Bun.write(join(linkedSource, "plugin.cfg"), '[plugin]\nversion="0.0.1"\n');
      await Bun.write(join(linkedSource, "my_own_file.gd"), "extends Node\n");
      await mkdir(join(projectPath, "addons"), { recursive: true });
      await symlink(linkedSource, getAddonDirectory(projectPath), "junction");

      const result = await installAddon(projectPath);
      expect(result.outcome).toBe("kept-linked-copy");
      expect(result.filesWritten).toBe(0);
      expect(result.filesRemoved).toBe(0);
      expect(await Bun.file(join(linkedSource, "my_own_file.gd")).exists()).toBe(true);
      expect(await Bun.file(join(linkedSource, "plugin.gd")).exists()).toBe(false);
      expect(await Bun.file(join(projectPath, "project.godot")).text()).toContain("godot_wingman/plugin.cfg");
    } finally {
      await rm(linkedSource, { recursive: true, force: true });
    }
  });
});
