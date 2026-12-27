import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  TELEMETRY_URL_ENVIRONMENT_VARIABLE,
  type UsageReport,
  UsageTelemetry,
  writeTelemetryFile,
} from "../../server/src/telemetry/telemetry.ts";
import worker from "../../telemetry-worker/src/index.ts";

interface DataPoint {
  indexes?: string[];
  blobs?: string[];
  doubles?: number[];
}

let dataPoints: DataPoint[] = [];
const environment = {
  USAGE: {
    writeDataPoint(event: DataPoint) {
      dataPoints.push(event);
    },
  },
};

function post(body: unknown, path = "/v1/usage", method = "POST"): Promise<Response> {
  return worker.fetch(
    new Request(`https://wingman-stats.albis.dev${path}`, {
      method,
      body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
    }),
    environment,
  );
}

const validReport: UsageReport = {
  schema: 1,
  installId: "00000000-0000-4000-8000-000000000000",
  version: "0.5.0",
  operatingSystem: "win32",
  architecture: "x64",
  godotVersion: "4.7.2.stable.official",
  aiClient: "claude-code",
  enabledToolCount: 40,
  tools: { get_status: { calls: 3, errors: 1 }, add_node: { calls: 1, errors: 0 } },
};

beforeEach(() => {
  dataPoints = [];
});

describe("telemetry worker", () => {
  test("stores one row per tool, with the counts as numbers", async () => {
    const response = await post(validReport);
    expect(response.status).toBe(200);
    expect(dataPoints).toHaveLength(2);
    expect(dataPoints[0]?.blobs).toEqual([
      "0.5.0",
      "win32",
      "x64",
      "4.7.2.stable.official",
      "claude-code",
      "get_status",
    ]);
    expect(dataPoints[0]?.doubles).toEqual([3, 1, 40, 0]);
  });

  test("stores refused calls as their own number", async () => {
    await post({ ...validReport, tools: { add_node: { calls: 4, errors: 1, refused: 2 } } });
    expect(dataPoints[0]?.doubles).toEqual([4, 1, 40, 2]);
    expect(
      (await post({ ...validReport, tools: { add_node: { calls: 1, errors: 0, refused: -1 } } })).status,
    ).toBe(400);
  });

  test("stores each reason as its own row that adds no calls", async () => {
    const reasons = {
      "SCRIPT_HAS_ERRORS:function_missing:edits": 3,
      "no reason: res://secret.gd": 1,
      OTHER: -1,
    };
    const response = await post({ ...validReport, tools: { edit_script: { calls: 5, errors: 4, reasons } } });
    expect(response.status).toBe(200);
    expect(dataPoints).toHaveLength(2);
    expect(dataPoints[1]?.blobs?.slice(5)).toEqual([
      "edit_script",
      "SCRIPT_HAS_ERRORS:function_missing:edits",
    ]);
    expect(dataPoints[1]?.doubles).toEqual([0, 0, 40, 0, 3]);
  });

  test("never writes more rows than Analytics Engine takes, and the counts come first", async () => {
    const reasons = Object.fromEntries("ABCDEFGHIJ".split("").map((letter) => [`REASON_${letter}`, 1]));
    const tools = Object.fromEntries(
      Array.from({ length: 60 }, (_, index) => [`t${index}`, { calls: 1, errors: 1, reasons }]),
    );
    expect((await post({ ...validReport, tools })).status).toBe(200);
    expect(dataPoints).toHaveLength(250);
    expect(dataPoints.slice(0, 60).every((point) => point.blobs?.length === 6)).toBe(true);
  });

  test("accepts a report about every tool there is", async () => {
    const tools = Object.fromEntries(
      Array.from({ length: 140 }, (_, index) => [`tool_${index}`, { calls: 1, errors: 0 }]),
    );
    expect((await post({ ...validReport, tools })).status).toBe(200);
  });

  test("accepts a missing Godot version", async () => {
    expect((await post({ ...validReport, godotVersion: null })).status).toBe(200);
    expect(dataPoints[0]?.blobs?.[3]).toBe("unknown");
  });

  test("rejects anything that is not a plain usage report, and stores nothing", async () => {
    const bad = [
      "not json",
      { ...validReport, schema: 2 },
      { ...validReport, installId: "../../etc/passwd" },
      { ...validReport, aiClient: "name (with brackets)" },
      { ...validReport, tools: {} },
      { ...validReport, tools: { "Bad Name": { calls: 1, errors: 0 } } },
      { ...validReport, tools: { get_status: { calls: -1, errors: 0 } } },
      { ...validReport, tools: { get_status: { calls: 1.5, errors: 0 } } },
    ];
    for (const body of bad) {
      expect((await post(body)).status).toBe(400);
    }
    expect(dataPoints).toHaveLength(0);
  });

  test("only POST to /v1/usage is accepted, and big bodies are refused", async () => {
    expect((await post(validReport, "/other")).status).toBe(404);
    expect((await post(validReport, "/v1/usage", "GET")).status).toBe(405);
    expect((await post("x".repeat(30_000))).status).toBe(413);
  });
});

describe("the real client against the worker", () => {
  let homeDirectory: string;
  beforeEach(async () => {
    homeDirectory = await mkdtemp(join(tmpdir(), "wingman-worker-test-"));
    process.env.GODOT_WINGMAN_HOME = homeDirectory;
  });
  afterEach(async () => {
    delete process.env.GODOT_WINGMAN_HOME;
    delete process.env[TELEMETRY_URL_ENVIRONMENT_VARIABLE];
    await rm(homeDirectory, { recursive: true, force: true });
  });

  test("a report from the client, with an awkward app name, is accepted", async () => {
    const receiver = Bun.serve({
      port: 0,
      fetch: (request) => worker.fetch(request, environment),
    });
    process.env[TELEMETRY_URL_ENVIRONMENT_VARIABLE] = `http://localhost:${receiver.port}/v1/usage`;
    try {
      await writeTelemetryFile({ enabled: true });
      const telemetry = new UsageTelemetry({
        getAiClientName: () => "Some AI App (beta) with a very very long name that goes on",
        getEnabledToolCount: () => 25,
        getGodotVersion: async () => "4.7.2.stable.mono.official.2a4be4b66",
        knownToolNames: () => ["get_status"],
      });
      await telemetry.recordToolCall("get_status", "ok");
      await telemetry.flush();
    } finally {
      receiver.stop(true);
    }
    expect(dataPoints).toHaveLength(1);
    expect(dataPoints[0]?.blobs?.[4]?.length).toBeLessThanOrEqual(40);
  });
});
