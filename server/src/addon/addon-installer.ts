/**
 * Copies the Godot addon into a project and turns it on.
 *
 * The addon files are built into this program (see scripts/bundle-addon.ts), so
 * people never download or copy the addon by hand. Installing again updates it:
 * files are rewritten and files from older versions are removed.
 *
 * Every install writes a manifest (file names and SHA-256 hashes) under the project's
 * .godot/godot_wingman folder. An update removes only files that the manifest lists and that
 * are still unchanged, and does not overwrite files the person changed; those are reported as
 * preserved. A project without a manifest (installed by an older version) is updated the old
 * way once and gets a manifest.
 *
 * Two copies are never touched: an addon folder that is a link (a junction or symbolic
 * link, used by people who develop the addon) and an addon that is newer than the one in
 * this program (an older server must not downgrade it).
 */
import { existsSync } from "node:fs";
import { lstat, mkdir, readdir, rm, stat } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { ADDON_FOLDER_NAME, ADDON_PLUGIN_CONFIG_RESOURCE_PATH } from "../product.ts";
import { compareVersions } from "../updates/updates.ts";
import { bundledAddonFiles } from "./addon-files.generated.ts";
import { addEnabledEditorPlugin, removeEnabledEditorPlugin } from "./project-file.ts";

/**
 * What installAddon did:
 * - "installed": the bundled addon was written (a new install or an update).
 * - "kept-linked-copy": the addon folder is a link, so nothing was written.
 * - "kept-newer-version": the project has a newer addon than this program, so nothing was written.
 */
export type AddonInstallOutcome = "installed" | "kept-linked-copy" | "kept-newer-version";

export interface AddonInstallResult {
  outcome: AddonInstallOutcome;
  addonDirectory: string;
  /** The addon version that is in the project now. */
  installedVersion: string;
  previousVersion: string | null;
  filesWritten: number;
  filesRemoved: number;
  /** Files of the addon folder that were kept as they are because the person changed them or they are not ours. */
  preservedFiles: string[];
  pluginWasAlreadyEnabled: boolean;
}

export class NotAGodotProjectError extends Error {
  constructor(projectPath: string) {
    super(`'${projectPath}' is not a Godot project: there is no project.godot file in it.`);
    this.name = "NotAGodotProjectError";
  }
}

export function getProjectFilePath(projectPath: string): string {
  return join(projectPath, "project.godot");
}

export function getAddonManifestPath(projectPath: string): string {
  return join(projectPath, ".godot", ADDON_FOLDER_NAME, "addon-manifest.json");
}

interface AddonManifest {
  manifestVersion: 1;
  addonVersion: string;
  /** Relative file path (with "/") to the SHA-256 of the file as it was written. */
  fileHashes: Record<string, string>;
}

function hashText(text: string): string {
  return new Bun.CryptoHasher("sha256").update(text).digest("hex");
}

async function readAddonManifest(projectPath: string): Promise<AddonManifest | null> {
  try {
    const parsed = JSON.parse(await Bun.file(getAddonManifestPath(projectPath)).text());
    if (
      parsed?.manifestVersion === 1 &&
      typeof parsed.fileHashes === "object" &&
      parsed.fileHashes !== null
    ) {
      return parsed as AddonManifest;
    }
  } catch {
    // No manifest, or it is damaged: ownership is unknown.
  }
  return null;
}

export function getAddonDirectory(projectPath: string): string {
  return join(projectPath, "addons", ADDON_FOLDER_NAME);
}

export function getBundledAddonVersion(): string {
  return readVersionFromPluginConfig(bundledAddonFiles["plugin.cfg"] ?? "") ?? "unknown";
}

/** The addon version installed in a project, or null when it is not installed. */
export async function getInstalledAddonVersion(projectPath: string): Promise<string | null> {
  const pluginConfigFile = Bun.file(join(getAddonDirectory(projectPath), "plugin.cfg"));
  if (!(await pluginConfigFile.exists())) {
    return null;
  }
  return readVersionFromPluginConfig(await pluginConfigFile.text());
}

/** True when the addon folder is a symbolic link or a Windows junction. */
async function isLink(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isSymbolicLink();
  } catch {
    return false;
  }
}

export async function installAddon(projectPath: string): Promise<AddonInstallResult> {
  const projectFilePath = getProjectFilePath(projectPath);
  if (!existsSync(projectFilePath)) {
    throw new NotAGodotProjectError(projectPath);
  }

  const addonDirectory = getAddonDirectory(projectPath);
  const previousVersion = await getInstalledAddonVersion(projectPath);
  const bundledVersion = getBundledAddonVersion();

  let outcome: AddonInstallOutcome = "installed";
  if (await isLink(addonDirectory)) {
    outcome = "kept-linked-copy";
  } else if (previousVersion !== null && compareVersions(previousVersion, bundledVersion) > 0) {
    outcome = "kept-newer-version";
  }

  let filesWritten = 0;
  let filesRemoved = 0;
  const preservedFiles: string[] = [];
  if (outcome === "installed") {
    const previousManifest = await readAddonManifest(projectPath);
    for (const [relativeFilePath, fileContent] of Object.entries(bundledAddonFiles)) {
      const targetPath = join(addonDirectory, relativeFilePath);
      await mkdir(dirname(targetPath), { recursive: true });
      const existingFile = Bun.file(targetPath);
      const existingText = (await existingFile.exists()) ? await existingFile.text() : null;
      if (existingText === fileContent) {
        continue;
      }
      const hashWeWrote = previousManifest?.fileHashes[relativeFilePath];
      if (existingText !== null && hashWeWrote !== undefined && hashText(existingText) !== hashWeWrote) {
        preservedFiles.push(relativeFilePath);
        continue;
      }
      await Bun.write(targetPath, fileContent);
      filesWritten++;
    }
    const removal = await removeFilesFromOlderVersions(addonDirectory, previousManifest);
    filesRemoved = removal.removedCount;
    preservedFiles.push(...removal.preservedFiles);
    await writeAddonManifest(projectPath, bundledVersion);
  }

  const projectFileText = await removeAddonFromBeforeTheRename(
    projectPath,
    await Bun.file(projectFilePath).text(),
  );
  const { text: updatedProjectFileText, changed } = addEnabledEditorPlugin(
    projectFileText,
    ADDON_PLUGIN_CONFIG_RESOURCE_PATH,
  );
  if (changed) {
    await Bun.write(projectFilePath, updatedProjectFileText);
  }

  return {
    outcome,
    addonDirectory,
    installedVersion: outcome === "installed" ? bundledVersion : (previousVersion ?? "unknown"),
    previousVersion,
    filesWritten,
    filesRemoved,
    preservedFiles,
    pluginWasAlreadyEnabled: !changed,
  };
}

/** Folder name of the addon in versions 0.1 to 0.3, before the project was renamed. */
const ADDON_FOLDER_NAME_BEFORE_THE_RENAME = "godot_pilot";

/**
 * Deletes the addon of versions 0.1 to 0.3 (addons/godot_pilot), so a project never runs
 * both. Returns the project file text without that plugin turned on.
 */
async function removeAddonFromBeforeTheRename(projectPath: string, projectFileText: string): Promise<string> {
  await rm(join(projectPath, "addons", ADDON_FOLDER_NAME_BEFORE_THE_RENAME), {
    recursive: true,
    force: true,
  });
  return removeEnabledEditorPlugin(
    projectFileText,
    `res://addons/${ADDON_FOLDER_NAME_BEFORE_THE_RENAME}/plugin.cfg`,
  ).text;
}

/**
 * Deletes addon files that the current version no longer has. Godot creates
 * "<script>.uid" files next to scripts; those go together with their script.
 *
 * With a manifest, only files it lists are deleted, and only when they are unchanged.
 * Without one (an install from before manifests) every file the current version does not
 * have is deleted, as before.
 */
async function removeFilesFromOlderVersions(
  addonDirectory: string,
  previousManifest: AddonManifest | null,
): Promise<{ removedCount: number; preservedFiles: string[] }> {
  let removedCount = 0;
  const preservedFiles: string[] = [];
  for (const filePath of await listFilesRecursively(addonDirectory)) {
    const relativeFilePath = relative(addonDirectory, filePath).replaceAll("\\", "/");
    const ownerFilePath = relativeFilePath.replace(/\.(uid|import)$/, "");
    if (relativeFilePath in bundledAddonFiles || ownerFilePath in bundledAddonFiles) {
      continue;
    }
    if (previousManifest) {
      const isSideFile = ownerFilePath !== relativeFilePath;
      const hashWeWrote = previousManifest.fileHashes[isSideFile ? ownerFilePath : relativeFilePath];
      const isOurs = hashWeWrote !== undefined;
      const isUnchanged = isSideFile || hashWeWrote === hashText(await Bun.file(filePath).text());
      if (!isOurs || !isUnchanged) {
        preservedFiles.push(relativeFilePath);
        continue;
      }
    }
    await rm(filePath, { force: true });
    removedCount++;
  }
  return { removedCount, preservedFiles };
}

async function writeAddonManifest(projectPath: string, addonVersion: string): Promise<void> {
  const fileHashes: Record<string, string> = {};
  for (const [relativeFilePath, fileContent] of Object.entries(bundledAddonFiles)) {
    fileHashes[relativeFilePath] = hashText(fileContent);
  }
  const manifest: AddonManifest = { manifestVersion: 1, addonVersion, fileHashes };
  await mkdir(dirname(getAddonManifestPath(projectPath)), { recursive: true });
  await Bun.write(getAddonManifestPath(projectPath), `${JSON.stringify(manifest, null, 2)}\n`);
}

async function listFilesRecursively(directory: string): Promise<string[]> {
  let entryNames: string[];
  try {
    entryNames = await readdir(directory);
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entryName of entryNames) {
    const entryPath = join(directory, entryName);
    if ((await stat(entryPath)).isDirectory()) {
      files.push(...(await listFilesRecursively(entryPath)));
    } else {
      files.push(entryPath);
    }
  }
  return files;
}

function readVersionFromPluginConfig(pluginConfigText: string): string | null {
  return /^version="([^"]*)"/m.exec(pluginConfigText)?.[1] ?? null;
}

/** A sentence for people and AIs that says why the addon in the project was or was not written. */
export function describeInstallOutcome(outcome: AddonInstallOutcome): string {
  switch (outcome) {
    case "installed":
      return "The addon was installed or updated.";
    case "kept-linked-copy":
      return "The addon folder is a link (a junction or symbolic link), so it was left as it is. Update the addon in the folder it points to.";
    case "kept-newer-version":
      return "The project already has a newer addon than this program, so it was left as it is. Update Godot Wingman to get the newest addon.";
  }
}
