/**
 * Anonymous usage counts, sent only when the person said yes (see docs/TELEMETRY.md).
 *
 * What is sent: the version, the operating system, the Godot version, the name of the
 * AI app, and for each tool how many times it was called, how many of those failed and
 * how many the person did not allow. With a second yes also why calls failed, in the fixed
 * words of error-reasons.ts.
 * What is never sent: project names, file paths, prompts, scene or game content, the
 * tool input or output, or the IP address (this code does not read it).
 *
 * The consent lives in telemetry.json in the product home folder. The Godot addon asks
 * once and writes it, `godot-wingman telemetry on|off` changes it. Without a "yes" nothing
 * is counted or sent.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { arch, platform } from "node:os";
import { dirname } from "node:path";
import { z } from "zod";
import { getTelemetryFilePath } from "../paths.ts";
import { PRODUCT_VERSION } from "../product.ts";

export const DEFAULT_TELEMETRY_URL = "https://wingman-stats.albis.dev/v1/usage";

/** Environment variables that switch telemetry off whatever the person answered. */
const OPT_OUT_ENVIRONMENT_VARIABLES = ["GODOT_WINGMAN_NO_TELEMETRY", "DO_NOT_TRACK"];

/** Tests point this to a local server. */
export const TELEMETRY_URL_ENVIRONMENT_VARIABLE = "GODOT_WINGMAN_TELEMETRY_URL";

/**
 * The receiver rejects a whole report when a text has other characters or is longer than
 * 40, so an app name like "tool (beta)" would lose all its counts. Make every text fit.
 */
export function makeShortText(value: string): string {
  const cleaned = value
    .replace(/[^A-Za-z0-9._+ -]/g, "-")
    .trim()
    .slice(0, 40);
  return cleaned === "" ? "unknown" : cleaned;
}

/** Enough to see what goes wrong, and small enough for the receiver. */
const MAXIMUM_REASONS_PER_TOOL = 10;
const MAXIMUM_REASONS_PER_REPORT = 40;

const FLUSH_INTERVAL_MILLISECONDS = 10 * 60 * 1000;
const SEND_TIMEOUT_MILLISECONDS = 5000;

const telemetryFileSchema = z.object({
  /** true: yes, false: no, missing: never asked. */
  enabled: z.boolean().optional(),
  /** true: also the reasons of errors. A yes from before 0.6.3 did not cover them. */
  errorReasons: z.boolean().optional(),
  /** Random, made on the first send. Not derived from anything on this computer. */
  installId: z.string().optional(),
});

export type TelemetryFile = z.infer<typeof telemetryFileSchema>;

export async function readTelemetryFile(): Promise<TelemetryFile> {
  try {
    const content: unknown = JSON.parse(await readFile(getTelemetryFilePath(), "utf8"));
    const parsedFile = telemetryFileSchema.safeParse(content);
    return parsedFile.success ? parsedFile.data : {};
  } catch {
    return {};
  }
}

export async function writeTelemetryFile(changes: Partial<TelemetryFile>): Promise<void> {
  const filePath = getTelemetryFilePath();
  await mkdir(dirname(filePath), { recursive: true });
  // Read last, so an answer given meanwhile is not written over.
  const current = await readTelemetryFile();
  await Bun.write(filePath, JSON.stringify({ ...current, ...changes }, null, 2));
}

export function isTelemetryDisabledByEnvironment(
  environment: Record<string, string | undefined> = process.env,
): boolean {
  return OPT_OUT_ENVIRONMENT_VARIABLES.some((name) => {
    const value = environment[name];
    return value !== undefined && value !== "" && value !== "0" && value.toLowerCase() !== "false";
  });
}

export interface TelemetryToolCount {
  calls: number;
  errors: number;
  /** Not allowed by the person or the permission mode. Left out when there were none. */
  refused?: number;
  /** Why calls failed (telemetry/error-reasons.ts) -> how often. Only after a yes to that. */
  reasons?: Record<string, number>;
}

/** "refused": the person or the permission mode did not allow it, so it did not run. */
export type ToolCallOutcome = "ok" | "failed" | "refused";

/** The whole message that is sent. Documented in docs/TELEMETRY.md. */
export interface UsageReport {
  schema: 1;
  installId: string;
  version: string;
  operatingSystem: string;
  architecture: string;
  godotVersion: string | null;
  aiClient: string;
  /** How many tools the AI can see: a measure of how much of its context we use. */
  enabledToolCount: number;
  tools: Record<string, TelemetryToolCount>;
}

export interface TelemetryOptions {
  /** Name of the AI app that connected (from the MCP handshake). */
  getAiClientName: () => string;
  getEnabledToolCount: () => number;
  getGodotVersion: () => Promise<string | null>;
  /** Only names in this list are counted, so nothing a person typed can be sent as a name. */
  knownToolNames: () => string[];
}

export class UsageTelemetry {
  private readonly counts = new Map<string, TelemetryToolCount>();
  private flushTimer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly options: TelemetryOptions) {}

  /** Starts the periodic send. Does nothing visible when the person has not said yes. */
  start(): void {
    this.flushTimer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MILLISECONDS);
    this.flushTimer.unref?.();
  }

  /** Counts the call, only when the person has already said yes. Never throws. */
  async recordToolCall(toolName: string, outcome: ToolCallOutcome, reason?: string): Promise<void> {
    if (!this.options.knownToolNames().includes(toolName) || isTelemetryDisabledByEnvironment()) {
      return;
    }
    const file = await readTelemetryFile();
    if (file.enabled !== true) {
      return;
    }
    const count = this.counts.get(toolName) ?? { calls: 0, errors: 0 };
    count.calls += 1;
    if (outcome === "failed") {
      count.errors += 1;
      if (reason !== undefined && file.errorReasons === true) {
        this.countReason(count, reason);
      }
    } else if (outcome === "refused") {
      count.refused = (count.refused ?? 0) + 1;
    }
    this.counts.set(toolName, count);
  }

  private countReason(count: TelemetryToolCount, reason: string): void {
    const reasons = count.reasons ?? {};
    const knownReasonCount = [...this.counts.values()].reduce(
      (sum, { reasons: toolReasons }) => sum + Object.keys(toolReasons ?? {}).length,
      0,
    );
    const isFull =
      Object.keys(reasons).length >= MAXIMUM_REASONS_PER_TOOL ||
      knownReasonCount >= MAXIMUM_REASONS_PER_REPORT;
    if (reasons[reason] === undefined && isFull) {
      return;
    }
    reasons[reason] = (reasons[reason] ?? 0) + 1;
    count.reasons = reasons;
  }

  /** Sends what was counted so far, if the person agreed. Never throws. */
  async flush(): Promise<void> {
    if (this.counts.size === 0 || isTelemetryDisabledByEnvironment()) {
      return;
    }
    try {
      const file = await readTelemetryFile();
      if (file.enabled !== true) {
        this.counts.clear();
        return;
      }
      let installId = file.installId;
      if (!installId) {
        installId = randomUUID();
        await writeTelemetryFile({ installId });
      }
      const report: UsageReport = {
        schema: 1,
        installId,
        version: makeShortText(PRODUCT_VERSION),
        operatingSystem: makeShortText(platform()),
        architecture: makeShortText(arch()),
        godotVersion: await this.options
          .getGodotVersion()
          .then((version) => (version === null ? null : makeShortText(version)))
          .catch(() => null),
        aiClient: makeShortText(this.options.getAiClientName()),
        enabledToolCount: this.options.getEnabledToolCount(),
        tools: Object.fromEntries(this.counts),
      };
      this.counts.clear();
      // The person may have changed the answer while the report was made.
      const currentAnswer = await readTelemetryFile();
      if (currentAnswer.enabled !== true) {
        return;
      }
      if (currentAnswer.errorReasons !== true) {
        for (const count of Object.values(report.tools)) {
          delete count.reasons;
        }
      }
      await fetch(process.env[TELEMETRY_URL_ENVIRONMENT_VARIABLE] ?? DEFAULT_TELEMETRY_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(report),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MILLISECONDS),
      });
    } catch {
      // Telemetry must never disturb the person's work.
    }
  }

  async stop(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    await this.flush();
  }
}
