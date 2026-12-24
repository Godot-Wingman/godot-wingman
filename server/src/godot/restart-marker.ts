/**
 * Remembers that a project's editor is restarting for an addon update.
 *
 * Between the old editor closing and the new one reporting itself, the project looks closed.
 * Another AI would then open it a second time, and two editors would save over each other. The
 * marker is a file, because every AI app has its own server process.
 */
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { getProductHomeDirectory, normalizePathForComparison } from "../paths.ts";

/** Longer than a restart may take; after it, a marker left by a crash no longer counts. */
const MARKER_LIFETIME_MILLISECONDS = 4 * 60 * 1000;

function getMarkerDirectory(): string {
  return join(getProductHomeDirectory(), "restarting");
}

function getMarkerPath(projectPath: string): string {
  const name = new Bun.CryptoHasher("sha256").update(normalizePathForComparison(projectPath)).digest("hex");
  return join(getMarkerDirectory(), `${name.slice(0, 32)}.json`);
}

export async function markRestarting(projectPath: string): Promise<void> {
  await mkdir(getMarkerDirectory(), { recursive: true });
  await Bun.write(getMarkerPath(projectPath), JSON.stringify({ projectPath, startedAt: Date.now() }));
}

export async function clearRestarting(projectPath: string): Promise<void> {
  await rm(getMarkerPath(projectPath), { force: true });
}

/** True while the project's editor restarts; without a project: while any editor does. */
export async function isRestarting(projectPath: string | null): Promise<boolean> {
  const paths =
    projectPath !== null
      ? [getMarkerPath(projectPath)]
      : (await readdir(getMarkerDirectory()).catch(() => [])).map((name) => join(getMarkerDirectory(), name));
  for (const path of paths) {
    try {
      const { startedAt } = JSON.parse(await readFile(path, "utf8")) as { startedAt: number };
      if (Date.now() - startedAt < MARKER_LIFETIME_MILLISECONDS) {
        return true;
      }
    } catch {
      // Not there, or being written right now.
    }
  }
  return false;
}
