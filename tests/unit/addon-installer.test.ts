import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getAddonDirectory,
  getAddonManifestPath,
  getBundledAddonVersion,
  getInstalledAddonVersion,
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

  describe("with the manifest", () => {
    test("writes a manifest and keeps files the person changed or added", async () => {
      await installAddon(projectPath);
      expect(JSON.parse(await Bun.file(getAddonManifestPath(projectPath)).text()).manifestVersion).toBe(1);

      const addonDirectory = getAddonDirectory(projectPath);
      await Bun.write(join(addonDirectory, "plugin.gd"), "# my own change\n");
      await Bun.write(join(addonDirectory, "my_notes.txt"), "keep me\n");

      const result = await installAddon(projectPath);
      expect(result.preservedFiles.sort()).toEqual(["my_notes.txt", "plugin.gd"]);
      expect(await Bun.file(join(addonDirectory, "plugin.gd")).text()).toBe("# my own change\n");
      expect(await Bun.file(join(addonDirectory, "my_notes.txt")).exists()).toBe(true);
    });

    test("removes a file an earlier version wrote and the person did not change", async () => {
      await installAddon(projectPath);
      const addonDirectory = getAddonDirectory(projectPath);
      const manifestPath = getAddonManifestPath(projectPath);
      const manifest = JSON.parse(await Bun.file(manifestPath).text());
      await Bun.write(join(addonDirectory, "old_script.gd"), "extends Node\n");
      manifest.fileHashes["old_script.gd"] = new Bun.CryptoHasher("sha256")
        .update("extends Node\n")
        .digest("hex");
      await Bun.write(manifestPath, JSON.stringify(manifest));

      const result = await installAddon(projectPath);
      expect(result.filesRemoved).toBe(1);
      expect(await Bun.file(join(addonDirectory, "old_script.gd")).exists()).toBe(false);
    });

    test("updates an addon that was replaced by hand after our last install", async () => {
      // For example: we installed 0.6.0, then the person copied 0.6.1 from the Asset Store over it.
      await installAddon(projectPath);
      await writeInstalledPluginConfig("0.0.2");
      const pluginScript = join(getAddonDirectory(projectPath), "plugin.gd");
      const currentPluginScript = await Bun.file(pluginScript).text();
      await Bun.write(pluginScript, "# plugin.gd of version 0.0.2\n");
      await Bun.write(join(getAddonDirectory(projectPath), "my_notes.txt"), "keep me\n");

      const result = await installAddon(projectPath);
      expect(await Bun.file(pluginScript).text()).toBe(currentPluginScript);
      expect(await getInstalledAddonVersion(projectPath)).toBe(getBundledAddonVersion());
      expect(result.preservedFiles).toEqual(["my_notes.txt"]);
      expect(await Bun.file(join(result.backupDirectory ?? "", "plugin.gd")).text()).toContain(
        "of version 0.0.2",
      );
    });

    test("an update replaces a file the person changed, and keeps a copy", async () => {
      await installAddon(projectPath);
      const manifestPath = getAddonManifestPath(projectPath);
      const manifest = JSON.parse(await Bun.file(manifestPath).text());
      await Bun.write(manifestPath, JSON.stringify({ ...manifest, addonVersion: "0.0.2" }));
      await writeInstalledPluginConfig("0.0.2");
      const pluginScript = join(getAddonDirectory(projectPath), "plugin.gd");
      await Bun.write(pluginScript, "# my own change\n");
      const result = await installAddon(projectPath);
      expect(await Bun.file(pluginScript).text()).not.toContain("my own change");
      expect(await Bun.file(join(result.backupDirectory ?? "", "plugin.gd")).text()).toBe(
        "# my own change\n",
      );
    });

    test("other line endings are not a change of the person", async () => {
      await installAddon(projectPath);
      const pluginScript = join(getAddonDirectory(projectPath), "plugin.gd");
      const text = await Bun.file(pluginScript).text();
      await Bun.write(pluginScript, text.replaceAll("\n", "\r\n"));
      const result = await installAddon(projectPath);
      expect(result.preservedFiles).toEqual([]);
      expect(result.backupDirectory).toBeNull();
    });

    test("without a manifest, a removed file of the person can be found again", async () => {
      await writeInstalledPluginConfig("0.0.1");
      await Bun.write(join(getAddonDirectory(projectPath), "my_helper.gd"), "# mine\n");
      const result = await installAddon(projectPath);
      expect(await Bun.file(join(result.backupDirectory ?? "", "my_helper.gd")).text()).toBe("# mine\n");
      expect((await installAddon(projectPath)).backupDirectory).toBeNull();
    });

    test("an install from before manifests still removes leftover files, once", async () => {
      await writeInstalledPluginConfig("0.0.1");
      await Bun.write(join(getAddonDirectory(projectPath), "leftover.gd"), "extends Node\n");
      const result = await installAddon(projectPath);
      expect(result.filesRemoved).toBe(1);
      expect(await Bun.file(getAddonManifestPath(projectPath)).exists()).toBe(true);
    });
  });
});
