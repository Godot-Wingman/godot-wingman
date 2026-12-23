/**
 * An AI sees the name of every tool, also in the toolsets it has not enabled, so it does
 * not have to guess what enabling one would give it.
 */
import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../../server/src/mcp/create-mcp-server.ts";

test("list_toolsets names the tools of every toolset, enabled or not", async () => {
  const { server, editors } = createMcpServer({ permissionMode: "full", initialToolsets: ["core"] });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "list-tests", version: "0.0.0" });
  await client.connect(clientTransport);
  const visibleNames = (await client.listTools()).tools.map((tool) => tool.name);
  const result = await client.callTool({ name: "list_toolsets", arguments: {} });
  const text = (result.content as { text: string }[])[0]?.text ?? "";

  expect(visibleNames).not.toContain("press_input");
  for (const name of ["run_game", "press_input", "get_game_tree", "setup_camera", "add_node"]) {
    expect(text).toMatch(new RegExp(`\\b${name}\\b`));
  }
  expect(client.getInstructions()).toContain("names every tool");

  editors.closeAll();
  await client.close();
});
