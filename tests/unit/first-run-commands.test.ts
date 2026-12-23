/**
 * The commands on a computer where Godot Wingman never ran: no settings file exists yet.
 * Bun 1.4 ends a program silently when Bun.file() reads a missing file and nothing else is
 * going on. In 0.5.0 the server closed at once for every new person, "doctor" printed nothing
 * and "install" stopped halfway. Read files with node:fs/promises instead.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const mainFile = join(import.meta.dir, "..", "..", "server", "src", "main.ts");
let emptyHome = "";

beforeAll(async () => {
  emptyHome = await mkdtemp(join(tmpdir(), "godot-wingman-first-run-"));
});

afterAll(async () => {
  await rm(emptyHome, { recursive: true, force: true });
});

async function runCommand(...commandArguments: string[]): Promise<string> {
  const program = Bun.spawn([process.execPath, mainFile, ...commandArguments], {
    env: {
      ...process.env,
      GODOT_WINGMAN_HOME: join(emptyHome, "product"),
      HOME: emptyHome,
      USERPROFILE: emptyHome,
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  const output = await new Response(program.stdout).text();
  expect(await program.exited).toBe(0);
  return output;
}

test("doctor, telemetry and billing answer on a computer where nothing is set up", async () => {
  const [doctor, telemetry, billing] = await Promise.all([
    runCommand("doctor"),
    runCommand("telemetry"),
    runCommand("billing"),
  ]);
  expect(doctor).toContain("No editor with the addon is running.");
  expect(telemetry).toContain("Anonymous usage counts: not asked yet (off)");
  expect(billing).toContain("How you pay for your AI: subscription");
}, 20_000);

test("install puts the whole addon in a project that never had it", async () => {
  const projectFile = join(emptyHome, "project.godot");
  await writeFile(projectFile, "config_version=5\n");
  await runCommand("install", emptyHome);
  const addonFolder = join(emptyHome, "addons", "godot_wingman");
  expect(await readFile(join(addonFolder, "plugin.cfg"), "utf8")).toContain("version=");
  expect(await readFile(join(addonFolder, "plugin.gd"), "utf8")).toContain("EditorPlugin");
  expect(await readFile(projectFile, "utf8")).toContain("res://addons/godot_wingman/plugin.cfg");
}, 20_000);

test("the MCP server answers an AI app on a computer where nothing is set up", async () => {
  const server = Bun.spawn([process.execPath, mainFile, "--no-update-check"], {
    env: {
      ...process.env,
      GODOT_WINGMAN_HOME: join(emptyHome, "server"),
      HOME: emptyHome,
      USERPROFILE: emptyHome,
    },
    stdin: "pipe",
    stdout: "pipe",
    stderr: "ignore",
  });
  const request = {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } },
  };
  server.stdin.write(`${JSON.stringify(request)}\n`);
  server.stdin.flush();
  try {
    // An ended program closes its output, so this read also ends when the server gave up.
    const { value } = await server.stdout.getReader().read();
    expect(new TextDecoder().decode(value)).toContain('"serverInfo"');
  } finally {
    server.kill();
  }
}, 20_000);

test("the server never reads files with Bun.file()", async () => {
  const sourceFolder = join(import.meta.dir, "..", "..", "server", "src");
  const offenders: string[] = [];
  for (const name of await readdir(sourceFolder, { recursive: true })) {
    if (!name.endsWith(".ts") || name.endsWith(".generated.ts")) {
      continue;
    }
    const code = (await readFile(join(sourceFolder, name), "utf8")).replace(/^\s*(\*|\/\/).*$/gm, "");
    if (code.includes("Bun.file(")) {
      offenders.push(name);
    }
  }
  expect(offenders).toEqual([]);
});
