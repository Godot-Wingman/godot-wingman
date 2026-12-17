/**
 * Getting OpenCode, the program Wingman AI runs on, onto the computer.
 *
 * Godot Wingman downloads one fixed version from OpenCode's own GitHub releases, only after the
 * person pressed the button that says so, and checks it against the checksum written here before
 * anything from it runs. The copy lives in Godot Wingman's data folder. An OpenCode the person
 * installed themselves is used when it is new enough, so nothing is downloaded then.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, open, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { getProductHomeDirectory } from "../paths.ts";

/** Change together with the checksums below. */
export const OPENCODE_VERSION = "1.19.6";
/** The oldest OpenCode the person may have installed themselves; 2.x has another interface. */
const OLDEST_USABLE_VERSION = [1, 19, 0];

export interface OpenCodeArchive {
  name: string;
  bytes: number;
  sha256: string;
}

/** From the release's asset list on GitHub (name, size, digest), read on 2026-12-17. */
const ARCHIVES: Record<string, OpenCodeArchive> = {
  "win32-x64": {
    name: "opencode-windows-x64.zip",
    bytes: 81943749,
    sha256: "fa31c9ec0bac7611ab12699ef8e2fc4c173fb95ac977b09b189b255b8f559bcc",
  },
  "win32-arm64": {
    name: "opencode-windows-arm64.zip",
    bytes: 75991503,
    sha256: "dc72cf0cc9d5b434607e83efc4d172b19020bbc749842681fa195a4c051a4deb",
  },
  "darwin-x64": {
    name: "opencode-darwin-x64.zip",
    bytes: 69315249,
    sha256: "39aabb10005059f80f007a119a33405dcd46325300993eb6cbcc961c7243dd31",
  },
  "darwin-arm64": {
    name: "opencode-darwin-arm64.zip",
    bytes: 64493115,
    sha256: "c0be3f34dde2fdcb31b25120f303c6ed5b69b828f16e5e0fbecff21a882adda1",
  },
  "linux-x64": {
    name: "opencode-linux-x64.tar.gz",
    bytes: 79862500,
    sha256: "47734e08968b30cc22a0bffb6d9feeed76ad4aa743213a12122040392d09a057",
  },
  "linux-arm64": {
    name: "opencode-linux-arm64.tar.gz",
    bytes: 78729407,
    sha256: "5b68c1f4c5e75b4134e664cc8f36d634d64208d4fcfe5bcf3b48bab699c2dbac",
  },
};

export function getOpenCodeArchive(
  platform: string = process.platform,
  architecture: string = process.arch,
): OpenCodeArchive | undefined {
  return ARCHIVES[`${platform}-${architecture}`];
}

function downloadedDirectory(): string {
  return join(getProductHomeDirectory(), "opencode", OPENCODE_VERSION);
}

function executableName(): string {
  return process.platform === "win32" ? "opencode.exe" : "opencode";
}

export function isUsableVersion(versionText: string): boolean {
  const numbers = versionText
    .trim()
    .split(".")
    .map((part) => Number.parseInt(part, 10));
  if (numbers[0] !== OLDEST_USABLE_VERSION[0]) {
    return false;
  }
  for (let index = 1; index < OLDEST_USABLE_VERSION.length; index++) {
    const difference = (numbers[index] ?? 0) - (OLDEST_USABLE_VERSION[index] ?? 0);
    if (difference !== 0) {
      return difference > 0;
    }
  }
  return true;
}

/** The OpenCode to run: the downloaded one, else the person's own if it fits; null when neither. */
export async function findOpenCode(): Promise<string | null> {
  const downloaded = join(downloadedDirectory(), executableName());
  if (existsSync(downloaded)) {
    return downloaded;
  }
  const installed = Bun.which("opencode");
  if (!installed) {
    return null;
  }
  try {
    const versionProcess = Bun.spawn([installed, "--version"], {
      stdout: "pipe",
      stderr: "ignore",
      windowsHide: true,
    });
    const versionText = await new Response(versionProcess.stdout).text();
    await versionProcess.exited;
    return isUsableVersion(versionText) ? installed : null;
  } catch {
    return null;
  }
}

export interface InstallOptions {
  archive?: OpenCodeArchive;
  directory?: string;
  fetcher?: (url: string) => Promise<Response>;
  onProgress?: (receivedBytes: number, totalBytes: number) => void;
}

/** Downloads, checks and unpacks OpenCode. Returns the path of the program. */
export async function installOpenCode(options: InstallOptions = {}): Promise<string> {
  const archive = options.archive ?? getOpenCodeArchive();
  if (!archive) {
    throw new Error(`OpenCode has no download for this computer (${process.platform}-${process.arch}).`);
  }
  const directory = options.directory ?? downloadedDirectory();
  const workDirectory = `${directory}.partial`;
  await rm(workDirectory, { recursive: true, force: true });
  await mkdir(workDirectory, { recursive: true });
  try {
    const archivePath = join(workDirectory, archive.name);
    await download(archive, archivePath, options);
    await unpack(archivePath, workDirectory);
    await rm(archivePath);
    const programName = executableName();
    if (!existsSync(join(workDirectory, programName))) {
      throw new Error(`The download did not contain ${programName}.`);
    }
    if (process.platform !== "win32") {
      await chmod(join(workDirectory, programName), 0o755);
    }
    await rm(directory, { recursive: true, force: true });
    await rename(workDirectory, directory);
    return join(directory, programName);
  } finally {
    await rm(workDirectory, { recursive: true, force: true });
  }
}

async function download(
  archive: OpenCodeArchive,
  archivePath: string,
  options: InstallOptions,
): Promise<void> {
  const url = `https://github.com/anomalyco/opencode/releases/download/v${OPENCODE_VERSION}/${archive.name}`;
  const response = await (options.fetcher ?? fetch)(url);
  if (!response.ok || !response.body) {
    throw new Error(`The download failed (HTTP ${response.status}).`);
  }
  const checksum = createHash("sha256");
  const file = await open(archivePath, "w");
  let receivedBytes = 0;
  try {
    for await (const chunk of response.body as ReadableStream<Uint8Array>) {
      receivedBytes += chunk.length;
      if (receivedBytes > archive.bytes) {
        throw new Error("The download is larger than expected.");
      }
      checksum.update(chunk);
      await file.write(chunk);
      options.onProgress?.(receivedBytes, archive.bytes);
    }
  } finally {
    await file.close();
  }
  if (checksum.digest("hex") !== archive.sha256) {
    throw new Error("The download does not match its checksum, so it was not used.");
  }
}

async function unpack(archivePath: string, directory: string): Promise<void> {
  // Windows' own tar reads zip files; a tar from Git or another tool on the PATH may not.
  const tar =
    process.platform === "win32"
      ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe")
      : "tar";
  const unpacking = Bun.spawn([tar, "-xf", archivePath, "-C", directory], {
    stdout: "ignore",
    stderr: "pipe",
    windowsHide: true,
  });
  const errorOutput = await new Response(unpacking.stderr).text();
  if ((await unpacking.exited) !== 0) {
    throw new Error(`The download could not be unpacked. ${errorOutput.trim()}`);
  }
}
