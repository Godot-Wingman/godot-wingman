/** Downloading OpenCode: a small archive made here stands in for the release. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getOpenCodeArchive,
  installOpenCode,
  isUsableVersion,
  type OpenCodeArchive,
} from "../../server/src/harness/opencode-install.ts";

const programName = process.platform === "win32" ? "opencode.exe" : "opencode";
const tar = process.platform === "win32" ? "C:\\Windows\\System32\\tar.exe" : "tar";
let directory = "";
let archiveContent: Uint8Array;
let archive: OpenCodeArchive;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "wingman-opencode-"));
  await writeFile(join(directory, programName), "not really a program");
  const made = Bun.spawnSync([tar, "-czf", "archive.tar.gz", programName], { cwd: directory });
  expect(made.exitCode).toBe(0);
  archiveContent = await readFile(join(directory, "archive.tar.gz"));
  archive = {
    name: "archive.tar.gz",
    bytes: archiveContent.length,
    sha256: createHash("sha256").update(archiveContent).digest("hex"),
  };
});

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

const answer = async () => new Response(archiveContent);

describe("installing OpenCode", () => {
  test("downloads, checks, unpacks and reports progress", async () => {
    const target = join(directory, "installed");
    const progress: number[] = [];
    const program = await installOpenCode({
      archive,
      directory: target,
      fetcher: answer,
      onProgress: (received) => progress.push(received),
    });
    expect(program).toBe(join(target, programName));
    expect(await readFile(program, "utf8")).toBe("not really a program");
    expect(progress.at(-1)).toBe(archive.bytes);
    expect(existsSync(`${target}.partial`)).toBe(false);
  });

  test("uses nothing from a download with another checksum", async () => {
    const target = join(directory, "tampered");
    await expect(
      installOpenCode({
        archive: { ...archive, sha256: "0".repeat(64) },
        directory: target,
        fetcher: answer,
      }),
    ).rejects.toThrow("checksum");
    expect(existsSync(target)).toBe(false);
    expect(existsSync(`${target}.partial`)).toBe(false);
  });

  test("stops a download that is larger than the release says", async () => {
    await expect(
      installOpenCode({
        archive: { ...archive, bytes: 10 },
        directory: join(directory, "large"),
        fetcher: answer,
      }),
    ).rejects.toThrow("larger");
  });

  test("has a checksum for every computer the program runs on", () => {
    for (const platform of ["win32", "darwin", "linux"]) {
      for (const architecture of ["x64", "arm64"]) {
        expect(getOpenCodeArchive(platform, architecture)?.sha256).toMatch(/^[0-9a-f]{64}$/);
      }
    }
  });

  test("accepts the person's own OpenCode only from the same major version", () => {
    expect(isUsableVersion("1.19.6\n")).toBe(true);
    expect(isUsableVersion("1.20.0")).toBe(true);
    expect(isUsableVersion("1.18.9")).toBe(false);
    expect(isUsableVersion("2.0.1")).toBe(false);
    expect(isUsableVersion("")).toBe(false);
  });
});
