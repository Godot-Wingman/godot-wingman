/**
 * Receives the anonymous usage counts from Godot Wingman and stores them in
 * Workers Analytics Engine. See docs/TELEMETRY.md for what is sent.
 *
 * This code never reads the client's IP address and never writes it anywhere.
 * Cloudflare itself still sees it while the request travels, as for any website.
 */

interface Env {
  USAGE: AnalyticsEngineDataset;
}

const MAXIMUM_BODY_BYTES = 20_000;
const MAXIMUM_TOOLS_PER_REPORT = 200;
const TOOL_NAME_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;
const SHORT_TEXT_PATTERN = /^[A-Za-z0-9._+ -]{1,40}$/;
/** The same as REASON_PATTERN in server/src/telemetry/error-reasons.ts. */
const REASON_PATTERN = /^[A-Z][A-Z_]{1,39}(:[A-Za-z0-9_./-]{1,60}){0,3}$/;
/** Analytics Engine stores at most this many rows for one request. */
const MAXIMUM_ROWS_PER_REPORT = 250;
const IDENTIFIER_PATTERN = /^[0-9a-f-]{36}$/;

interface ToolCount {
  calls: number;
  errors: number;
  refused: number;
  /** Why calls failed -> how often. */
  reasons: [string, number][];
}

interface Report {
  installId: string;
  version: string;
  operatingSystem: string;
  architecture: string;
  godotVersion: string;
  aiClient: string;
  enabledToolCount: number;
  tools: [string, ToolCount][];
}

function isShortText(value: unknown): value is string {
  return typeof value === "string" && SHORT_TEXT_PATTERN.test(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1_000_000;
}

/** Only reasons that look like ours; the rest is thrown away, the counts stay. */
function readReasons(value: unknown): [string, number][] {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.entries(value).filter(
    (entry): entry is [string, number] => REASON_PATTERN.test(entry[0]) && isCount(entry[1]) && entry[1] > 0,
  );
}

/** Returns the checked report, or null when anything looks wrong. Nothing unknown is kept. */
function readReport(body: unknown): Report | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const raw = body as Record<string, unknown>;
  if (raw.schema !== 1 || typeof raw.installId !== "string" || !IDENTIFIER_PATTERN.test(raw.installId)) {
    return null;
  }
  if (!isShortText(raw.version) || !isShortText(raw.operatingSystem) || !isShortText(raw.architecture)) {
    return null;
  }
  if (!isShortText(raw.aiClient) || !isCount(raw.enabledToolCount)) {
    return null;
  }
  const godotVersion = raw.godotVersion === null ? "unknown" : raw.godotVersion;
  if (!isShortText(godotVersion)) {
    return null;
  }
  if (typeof raw.tools !== "object" || raw.tools === null) {
    return null;
  }
  const tools: [string, ToolCount][] = [];
  for (const [name, count] of Object.entries(raw.tools)) {
    const countRecord = count as Record<string, unknown> | null;
    if (!TOOL_NAME_PATTERN.test(name) || typeof countRecord !== "object" || countRecord === null) {
      return null;
    }
    // Older versions do not send "refused".
    const refused = countRecord.refused ?? 0;
    if (!isCount(countRecord.calls) || !isCount(countRecord.errors) || !isCount(refused)) {
      return null;
    }
    tools.push([
      name,
      {
        calls: countRecord.calls,
        errors: countRecord.errors,
        refused,
        reasons: readReasons(countRecord.reasons),
      },
    ]);
  }
  if (tools.length === 0 || tools.length > MAXIMUM_TOOLS_PER_REPORT) {
    return null;
  }
  return {
    installId: raw.installId,
    version: raw.version,
    operatingSystem: raw.operatingSystem,
    architecture: raw.architecture,
    godotVersion,
    aiClient: raw.aiClient,
    enabledToolCount: raw.enabledToolCount,
    tools,
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/v1/usage") {
      return new Response("Not found", { status: 404 });
    }
    if (request.method !== "POST") {
      return new Response("Use POST", { status: 405 });
    }
    const text = await request.text();
    if (text.length > MAXIMUM_BODY_BYTES) {
      return new Response("Too large", { status: 413 });
    }
    let report: Report | null = null;
    try {
      report = readReport(JSON.parse(text));
    } catch {
      report = null;
    }
    if (!report) {
      return new Response("Bad report", { status: 400 });
    }
    // One row per tool: easy to sum calls and errors by version, system, AI app or tool.
    const { installId, version, operatingSystem, architecture, godotVersion, aiClient } = report;
    const sender = [version, operatingSystem, architecture, godotVersion, aiClient];
    for (const [toolName, count] of report.tools) {
      env.USAGE.writeDataPoint({
        indexes: [installId],
        blobs: [...sender, toolName],
        doubles: [count.calls, count.errors, report.enabledToolCount, count.refused],
      });
    }
    // One more row per reason of errors, with zero calls so that sums over calls stay right.
    const reasonRows = report.tools.flatMap(([toolName, count]) =>
      count.reasons.map(([reason, times]) => ({ toolName, reason, times })),
    );
    for (const { toolName, reason, times } of reasonRows.slice(
      0,
      MAXIMUM_ROWS_PER_REPORT - report.tools.length,
    )) {
      env.USAGE.writeDataPoint({
        indexes: [installId],
        blobs: [...sender, toolName, reason],
        doubles: [0, 0, report.enabledToolCount, 0, times],
      });
    }
    return new Response("ok");
  },
};
