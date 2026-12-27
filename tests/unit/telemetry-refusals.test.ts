/**
 * A change the person did not allow is counted as refused; a tool that broke is an error.
 */
import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { type EditorConnection, EditorRequestError } from "../../server/src/godot/editor-connection.ts";
import { createMcpServer } from "../../server/src/mcp/create-mcp-server.ts";
import {
  TELEMETRY_URL_ENVIRONMENT_VARIABLE,
  type UsageReport,
  writeTelemetryFile,
} from "../../server/src/telemetry/telemetry.ts";

let homeDirectory = "";
const receivedReports: UsageReport[] = [];
let receiver: ReturnType<typeof Bun.serve>;

beforeAll(async () => {
  homeDirectory = await mkdtemp(join(tmpdir(), "wingman-refusals-"));
  process.env.GODOT_WINGMAN_HOME = homeDirectory;
  receiver = Bun.serve({
    port: 0,
    fetch: async (request) => {
      receivedReports.push((await request.json()) as UsageReport);
      return new Response("ok");
    },
  });
  process.env[TELEMETRY_URL_ENVIRONMENT_VARIABLE] = `http://127.0.0.1:${receiver.port}/v1/usage`;
  await writeTelemetryFile({ enabled: true, errorReasons: true });
});

afterAll(async () => {
  receiver.stop(true);
  delete process.env.GODOT_WINGMAN_HOME;
  delete process.env[TELEMETRY_URL_ENVIRONMENT_VARIABLE];
  await rm(homeDirectory, { recursive: true, force: true });
});

test("a refused change is not counted as an error", async () => {
  const { server, editors, telemetry } = createMcpServer({
    permissionMode: "full",
    initialToolsets: ["scene"],
  });
  const refusingEditor = {
    isOpen: true,
    request: async () => ({ allowed: false, mode: "read-only", reason: "read-only", activity_id: 1 }),
  } as unknown as EditorConnection;
  const connection = spyOn(editors, "getConnection").mockResolvedValue(refusingEditor);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "refusal-tests", version: "0.0.0" });
  await client.connect(clientTransport);

  await client.callTool({ name: "add_node", arguments: { type: "Node" } });
  await telemetry.flush();

  expect(receivedReports[0]?.tools).toEqual({ add_node: { calls: 1, errors: 0, refused: 1 } });
  connection.mockRestore();
  editors.closeAll();
  await client.close();
});

test("a call is counted with the reason it failed for, also when its input was refused", async () => {
  receivedReports.length = 0;
  const { server, editors, telemetry } = createMcpServer({
    permissionMode: "full",
    initialToolsets: ["scene"],
  });
  const failingEditor = {
    isOpen: true,
    request: async (method: string) => {
      if (method === "add_node") {
        throw new EditorRequestError("UNKNOWN_TYPE", "'SecretBoss' is not a class");
      }
      return { allowed: true, mode: "full", reason: "", activity_id: 1 };
    },
  } as unknown as EditorConnection;
  const connection = spyOn(editors, "getConnection").mockResolvedValue(failingEditor);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "reason-tests", version: "0.0.0" });
  await client.connect(clientTransport);

  // null and an empty text are read as "not given", so this reaches the editor.
  await client.callTool({ name: "add_node", arguments: { type: "SecretBoss", name: "", index: null } });
  await client.callTool({ name: "add_node", arguments: {} });
  await client.callTool({ name: "add_node", arguments: { type: "Node", secret_field: 1 } });
  await telemetry.flush();

  expect(receivedReports[0]?.tools).toEqual({
    add_node: {
      calls: 3,
      errors: 3,
      reasons: { UNKNOWN_TYPE: 1, "INVALID_INPUT:missing:type": 1, "INVALID_INPUT:unknown_field": 1 },
    },
  });
  expect(JSON.stringify(receivedReports)).not.toMatch(/secret/i);
  connection.mockRestore();
  editors.closeAll();
  await client.close();
});
