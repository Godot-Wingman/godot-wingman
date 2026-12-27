import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  isTelemetryDisabledByEnvironment,
  makeShortText,
  readTelemetryFile,
  TELEMETRY_URL_ENVIRONMENT_VARIABLE,
  type UsageReport,
  UsageTelemetry,
  writeTelemetryFile,
} from "../../server/src/telemetry/telemetry.ts";

let homeDirectory: string;
let receivedReports: UsageReport[];
let receiver: ReturnType<typeof Bun.serve>;

function createTelemetry(): UsageTelemetry {
  return new UsageTelemetry({
    getAiClientName: () => "test-ai",
    getEnabledToolCount: () => 12,
    getGodotVersion: async () => "4.7.2",
    knownToolNames: () => ["get_status", "add_node"],
  });
}

beforeEach(async () => {
  homeDirectory = await mkdtemp(join(tmpdir(), "wingman-telemetry-"));
  process.env.GODOT_WINGMAN_HOME = homeDirectory;
  receivedReports = [];
  receiver = Bun.serve({
    port: 0,
    fetch: async (request) => {
      receivedReports.push((await request.json()) as UsageReport);
      return new Response("ok");
    },
  });
  process.env[TELEMETRY_URL_ENVIRONMENT_VARIABLE] = `http://127.0.0.1:${receiver.port}/v1/usage`;
});

afterEach(async () => {
  receiver.stop(true);
  delete process.env.GODOT_WINGMAN_HOME;
  delete process.env[TELEMETRY_URL_ENVIRONMENT_VARIABLE];
  delete process.env.GODOT_WINGMAN_NO_TELEMETRY;
  await rm(homeDirectory, { recursive: true, force: true });
});

describe("usage telemetry", () => {
  test("sends nothing when the person was never asked", async () => {
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("get_status", "ok");
    await telemetry.flush();
    expect(receivedReports).toHaveLength(0);
  });

  test("sends nothing when the person said no", async () => {
    await writeTelemetryFile({ enabled: false });
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("get_status", "ok");
    await telemetry.flush();
    expect(receivedReports).toHaveLength(0);
  });

  test("sends counts after a yes, with a random id that stays the same", async () => {
    await writeTelemetryFile({ enabled: true });
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("get_status", "ok");
    await telemetry.recordToolCall("get_status", "failed");
    await telemetry.recordToolCall("add_node", "ok");
    await telemetry.flush();

    expect(receivedReports).toHaveLength(1);
    const [report] = receivedReports;
    expect(report?.tools).toEqual({
      get_status: { calls: 2, errors: 1 },
      add_node: { calls: 1, errors: 0 },
    });
    expect(report?.aiClient).toBe("test-ai");
    expect(report?.godotVersion).toBe("4.7.2");
    expect(report?.enabledToolCount).toBe(12);
    expect(Object.keys(report ?? {}).sort()).toEqual(
      [
        "aiClient",
        "architecture",
        "enabledToolCount",
        "godotVersion",
        "installId",
        "operatingSystem",
        "schema",
        "tools",
        "version",
      ].sort(),
    );

    await telemetry.recordToolCall("get_status", "ok");
    await telemetry.flush();
    expect(receivedReports).toHaveLength(2);
    expect(receivedReports[1]?.installId).toBe(report?.installId);
    expect((await readTelemetryFile()).installId).toBe(report?.installId);
  });

  test("counts nothing that happened before the yes", async () => {
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("get_status", "ok");
    await writeTelemetryFile({ enabled: true });
    await telemetry.flush();
    expect(receivedReports).toHaveLength(0);
  });

  test("counts a refused call apart from a failed one", async () => {
    await writeTelemetryFile({ enabled: true });
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("add_node", "refused");
    await telemetry.recordToolCall("add_node", "failed");
    await telemetry.flush();
    expect(receivedReports[0]?.tools).toEqual({ add_node: { calls: 2, errors: 1, refused: 1 } });
  });

  test("reasons of errors are only sent after a yes that covered them", async () => {
    await writeTelemetryFile({ enabled: true });
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("add_node", "failed", "UNKNOWN_TYPE");
    await telemetry.flush();
    expect(receivedReports[0]?.tools).toEqual({ add_node: { calls: 1, errors: 1 } });

    await writeTelemetryFile({ errorReasons: true });
    await telemetry.recordToolCall("add_node", "failed", "UNKNOWN_TYPE");
    await telemetry.recordToolCall("add_node", "failed", "UNKNOWN_TYPE");
    await telemetry.recordToolCall("add_node", "failed", "NODE_NOT_FOUND");
    await telemetry.flush();
    expect(receivedReports[1]?.tools).toEqual({
      add_node: { calls: 3, errors: 3, reasons: { UNKNOWN_TYPE: 2, NODE_NOT_FOUND: 1 } },
    });

    await telemetry.recordToolCall("add_node", "failed", "UNKNOWN_TYPE");
    await writeTelemetryFile({ errorReasons: false });
    await telemetry.flush();
    expect(receivedReports[2]?.tools).toEqual({ add_node: { calls: 1, errors: 1 } });
  });

  test("a no that comes while the report is being made still counts", async () => {
    await writeTelemetryFile({ enabled: true, errorReasons: true });
    const telemetry = new UsageTelemetry({
      getAiClientName: () => "test-ai",
      getEnabledToolCount: () => 12,
      getGodotVersion: async () => {
        await writeTelemetryFile({ enabled: false });
        return "4.7.2";
      },
      knownToolNames: () => ["add_node"],
    });
    await telemetry.recordToolCall("add_node", "failed", "UNKNOWN_TYPE");
    await telemetry.flush();
    expect(receivedReports).toHaveLength(0);
    expect((await readTelemetryFile()).enabled).toBe(false);
  });

  test("a no to everything also covers the reasons", async () => {
    await writeTelemetryFile({ enabled: false, errorReasons: true });
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("add_node", "failed", "UNKNOWN_TYPE");
    await telemetry.flush();
    expect(receivedReports).toHaveLength(0);
  });

  test("a report never holds too many different reasons, and counts every error", async () => {
    await writeTelemetryFile({ enabled: true, errorReasons: true });
    const telemetry = createTelemetry();
    for (let index = 0; index < 30; index += 1) {
      await telemetry.recordToolCall("add_node", "failed", `REASON:kind${index}`);
    }
    await telemetry.flush();
    expect(receivedReports[0]?.tools.add_node?.errors).toBe(30);
    expect(Object.keys(receivedReports[0]?.tools.add_node?.reasons ?? {})).toHaveLength(10);
  });

  test("ignores tool names it does not know", async () => {
    await writeTelemetryFile({ enabled: true });
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("a secret project name", "ok");
    await telemetry.flush();
    expect(receivedReports).toHaveLength(0);
  });

  test("the environment switch wins over a yes", async () => {
    await writeTelemetryFile({ enabled: true });
    process.env.GODOT_WINGMAN_NO_TELEMETRY = "1";
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("get_status", "ok");
    await telemetry.flush();
    expect(receivedReports).toHaveLength(0);
    expect(isTelemetryDisabledByEnvironment({ DO_NOT_TRACK: "1" })).toBe(true);
    expect(isTelemetryDisabledByEnvironment({ DO_NOT_TRACK: "0" })).toBe(false);
  });

  test("an unreachable server does not throw", async () => {
    await writeTelemetryFile({ enabled: true });
    process.env[TELEMETRY_URL_ENVIRONMENT_VARIABLE] = "http://127.0.0.1:1/v1/usage";
    const telemetry = createTelemetry();
    await telemetry.recordToolCall("get_status", "ok");
    await telemetry.flush();
  });

  test("texts the receiver would reject are made to fit", () => {
    expect(makeShortText("gemini-cli (godot)")).toBe("gemini-cli -godot-");
    expect(makeShortText("x".repeat(100)).length).toBe(40);
    expect(makeShortText("   ")).toBe("unknown");
    expect(makeShortText("claude-code")).toBe("claude-code");
  });
});
