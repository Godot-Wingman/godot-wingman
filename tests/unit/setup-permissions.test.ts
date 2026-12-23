/**
 * The tools that install, create and update follow the permission modes, also when no
 * Godot editor is running to ask the person.
 */
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../../server/src/mcp/create-mcp-server.ts";
import type { PermissionMode } from "../../server/src/mcp/permission-mode.ts";
import { HOME_OVERRIDE_ENVIRONMENT_VARIABLE } from "../../server/src/product.ts";

let temporaryRoot = "";
let previousHome: string | undefined;

beforeAll(async () => {
  temporaryRoot = await mkdtemp(join(tmpdir(), "godot-wingman-setup-"));
  previousHome = process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE];
  process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE] = join(temporaryRoot, "home");
});

afterAll(async () => {
  if (previousHome === undefined) {
    delete process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE];
  } else {
    process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE] = previousHome;
  }
  await rm(temporaryRoot, { recursive: true, force: true });
});

async function connect(permissionMode: PermissionMode) {
  const { server, editors } = createMcpServer({ permissionMode, initialToolsets: ["core"] });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "setup-tests", version: "0.0.0" });
  await client.connect(clientTransport);
  return {
    async listToolNames() {
      return (await client.listTools()).tools.map((tool) => tool.name);
    },
    async callTool(name: string, toolArguments: Record<string, unknown> = {}) {
      const result = await client.callTool({ name, arguments: toolArguments });
      const content = result.content as { text?: string }[];
      return { text: content.map((item) => item.text ?? "").join("\n"), isError: result.isError === true };
    },
    async close() {
      editors.closeAll();
      await client.close();
    },
  };
}

describe("setup tools without a running editor", () => {
  test("read-only hides them, but not opening a project", async () => {
    const ai = await connect("read-only");
    const names = await ai.listToolNames();
    expect(names).not.toContain("install_addon");
    expect(names).not.toContain("create_project");
    expect(names).not.toContain("update_godot_wingman");
    expect(names).toContain("launch_editor");
    await ai.close();
  });

  test("an update needs the person, so it does not run with nobody to ask", async () => {
    const network = spyOn(globalThis, "fetch").mockImplementation((async () => {
      throw new Error("the test does not use the network");
    }) as unknown as typeof fetch);
    const ai = await connect("full");
    const outcome = await ai.callTool("update_godot_wingman");
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("godot-wingman update");
    expect(network).not.toHaveBeenCalled();
    network.mockRestore();
    await ai.close();
  });

  test("Ask first does not create a project with nobody to ask", async () => {
    const ai = await connect("confirm");
    const projectPath = join(temporaryRoot, "new-game");
    const outcome = await ai.callTool("create_project", { project_path: projectPath, open_editor: false });
    expect(outcome.isError).toBe(true);
    expect(existsSync(join(projectPath, "project.godot"))).toBe(false);
    await ai.close();
  });
});
