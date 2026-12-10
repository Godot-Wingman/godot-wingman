/**
 * Tests of `--images off`: tool results for AIs that cannot see pictures carry no image block.
 */
import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../../server/src/mcp/create-mcp-server.ts";
import { defineTool, imageResult } from "../../server/src/mcp/tool-definition.ts";

const screenshotTool = defineTool({
  name: "fake_screenshot",
  title: "Fake screenshot",
  description: "Returns a picture.",
  inputShape: {},
  access: "read",
  async run() {
    return imageResult("AAAA", "image/png", "the caption");
  },
});

async function callFakeScreenshot(sendImages: boolean | undefined): Promise<{ type: string }[]> {
  const { server } = createMcpServer({
    permissionMode: "full",
    initialToolsets: ["fake"],
    toolsets: [
      {
        name: "fake",
        title: "Fake",
        description: "Test tools.",
        alwaysEnabled: true,
        tools: [screenshotTool],
      },
    ],
    sendImages,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "test-app", version: "0.0.0" });
  await client.connect(clientTransport);
  const result = await client.callTool({ name: "fake_screenshot", arguments: {} });
  await client.close();
  return (result.content ?? []) as { type: string }[];
}

test("images are sent by default", async () => {
  const content = await callFakeScreenshot(undefined);
  expect(content.some((item) => item.type === "image")).toBe(true);
});

test("with images off the result has no image block, only text", async () => {
  const content = await callFakeScreenshot(false);
  expect(content.some((item) => item.type === "image")).toBe(false);
  const texts = content.map((item) => (item as { text?: string }).text ?? "").join("\n");
  expect(texts).toContain("the caption");
  expect(texts).toContain("image sending is off");
});
