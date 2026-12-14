import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  API_MAXIMUM_EMPTY_WAITS,
  BILLING_ENVIRONMENT_VARIABLE,
  parseBilling,
  readBilling,
} from "../../server/src/billing.ts";
import { buildServerInstructions } from "../../server/src/mcp/server-instructions.ts";
import type { ToolContext } from "../../server/src/mcp/tool-definition.ts";
import { updateSettings } from "../../server/src/settings.ts";
import { waitForPersonMessageTool } from "../../server/src/tools/core/editor-tools.ts";

let homeDirectory: string;

beforeEach(async () => {
  homeDirectory = await mkdtemp(join(tmpdir(), "wingman-billing-test-"));
  process.env.GODOT_WINGMAN_HOME = homeDirectory;
});

afterEach(async () => {
  delete process.env.GODOT_WINGMAN_HOME;
  delete process.env[BILLING_ENVIRONMENT_VARIABLE];
  await rm(homeDirectory, { recursive: true, force: true });
});

function contextWith(billing: "api" | "subscription", messageArrived: boolean): ToolContext {
  return {
    billing,
    editors: { request: async () => ({ message_arrived: messageArrived }) },
  } as unknown as ToolContext;
}

async function waitOnce(context: ToolContext): Promise<string> {
  const result = await waitForPersonMessageTool.run({}, context);
  return (result.content[0] as { text: string }).text;
}

describe("how the person pays for their AI", () => {
  test("is subscription unless set, saved in settings, and the environment wins", async () => {
    expect(await readBilling()).toBe("subscription");
    await updateSettings({ billing: "api" });
    expect(await readBilling()).toBe("api");
    process.env[BILLING_ENVIRONMENT_VARIABLE] = "Subscription";
    expect(await readBilling()).toBe("subscription");
    expect(parseBilling("pay-as-you-go")).toBeUndefined();
  });

  test("the instructions tell a subscription AI to keep listening and an API AI not to", () => {
    expect(buildServerInstructions("subscription")).toContain("keep calling it");
    const apiInstructions = buildServerInstructions("api");
    expect(apiInstructions).toContain("pays per use");
    expect(apiInstructions).not.toContain("keep calling it");
  });

  test("an AI paid per use is told to stop after a long silence, a subscription AI never", async () => {
    const apiContext = contextWith("api", false);
    for (let wait = 1; wait < API_MAXIMUM_EMPTY_WAITS; wait++) {
      expect(await waitOnce(apiContext)).toContain("No message yet");
    }
    expect(await waitOnce(apiContext)).toContain("Stop listening now");
    expect(await waitOnce(apiContext)).toContain("No message yet");

    const subscriptionContext = contextWith("subscription", false);
    for (let wait = 0; wait < API_MAXIMUM_EMPTY_WAITS * 2; wait++) {
      expect(await waitOnce(subscriptionContext)).toContain("No message yet");
    }
  });

  test("a message resets the count of empty waits", async () => {
    const apiContext = contextWith("api", false);
    for (let wait = 1; wait < API_MAXIMUM_EMPTY_WAITS; wait++) {
      await waitOnce(apiContext);
    }
    expect(await waitOnce(contextWith("api", true))).toContain("The person wrote to you");
    expect(await waitOnce(apiContext)).toContain("No message yet");
  });
});
