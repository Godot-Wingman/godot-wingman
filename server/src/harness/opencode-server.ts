/**
 * One `opencode serve` program and the HTTP connection to it.
 *
 * The server listens on 127.0.0.1 on a port the system picks, and every request needs a password made
 * for this one start, so no other program on the computer can drive the AI.
 */
import { type HarnessProcess, startHarnessProcess } from "./harness-process.ts";
import { findOpenCode } from "./opencode-install.ts";

const START_TIMEOUT_MILLISECONDS = 30_000;
const LISTENING_LINE = /listening on (http:\/\/127\.0\.0\.1:\d+)/;

export interface OpenCodeServerOptions {
  projectPath: string;
  /** Extra environment variables: the OpenCode configuration and the person's API keys. */
  environment: Record<string, string>;
}

/** What a conversation needs from a server. Tests put a fake one in its place. */
export interface OpenCodeConnection {
  request(method: string, path: string, body?: unknown): Promise<{ status: number; data: unknown }>;
  /** Calls onEvent for every server event until stop(); onClosed once when the stream ends by itself. */
  listen(onEvent: (event: unknown) => void, onClosed: (reason: string) => void): void;
  stop(): void;
}

export type ConnectOpenCode = (options: OpenCodeServerOptions) => Promise<OpenCodeConnection>;

export const startOpenCodeServer: ConnectOpenCode = async (options) => {
  const program = await findOpenCode();
  if (!program) {
    throw new Error("OpenCode is not on this computer yet. Press Start in the Wingman AI tab to get it.");
  }
  const password = crypto.randomUUID();
  let processHandle: HarnessProcess | null = null;
  // Also when this program ends while OpenCode is still starting, or without stopping it.
  const stopProgram = () => {
    process.off("exit", stopProgram);
    processHandle?.kill();
    processHandle = null;
  };
  process.on("exit", stopProgram);
  const baseUrl = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      stopProgram();
      reject(new Error("OpenCode did not start in time."));
    }, START_TIMEOUT_MILLISECONDS);
    processHandle = startHarnessProcess({
      command: [program, "serve", "--hostname", "127.0.0.1", "--port", "0"],
      workingDirectory: options.projectPath,
      environment: { ...options.environment, OPENCODE_SERVER_PASSWORD: password },
      keepInputOpen: true,
      onStdoutLine: (line) => {
        const address = line.match(LISTENING_LINE)?.[1];
        if (address) {
          clearTimeout(timer);
          resolve(address);
        }
      },
      onExit: (exitCode, errorOutput) => {
        clearTimeout(timer);
        reject(new Error(errorOutput || `OpenCode stopped while starting (exit code ${exitCode}).`));
      },
    });
  });

  return openCodeConnection(baseUrl, password, stopProgram);
};

/** The HTTP side alone, for a server that is already running. */
export function openCodeConnection(
  baseUrl: string,
  password: string,
  stopServer: () => void,
): OpenCodeConnection {
  const authorization = `Basic ${btoa(`opencode:${password}`)}`;
  const eventStream = new AbortController();
  return {
    async request(method, path, body) {
      const response = await fetch(baseUrl + path, {
        method,
        headers: { authorization, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      let data: unknown = text;
      try {
        data = text === "" ? null : JSON.parse(text);
      } catch {
        // Not JSON: keep the text, it is only used in error messages.
      }
      return { status: response.status, data };
    },
    listen(onEvent, onClosed) {
      void readServerSentEvents(`${baseUrl}/event`, authorization, eventStream.signal, onEvent)
        .then(() => "The connection to OpenCode closed.")
        .catch((error: unknown) => `The connection to OpenCode failed: ${String(error)}`)
        .then((reason) => {
          if (!eventStream.signal.aborted) {
            onClosed(reason);
          }
        });
    },
    stop() {
      eventStream.abort();
      stopServer();
    },
  };
}

async function readServerSentEvents(
  url: string,
  authorization: string,
  signal: AbortSignal,
  onEvent: (event: unknown) => void,
): Promise<void> {
  // The stream stays quiet while the person thinks, so no request timeout applies to it.
  const response = await fetch(url, { headers: { authorization }, signal, timeout: false } as RequestInit);
  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status}`);
  }
  const decoder = new TextDecoder();
  let pendingText = "";
  for await (const chunk of response.body as ReadableStream<Uint8Array>) {
    pendingText += decoder.decode(chunk, { stream: true });
    const blocks = pendingText.split("\n\n");
    pendingText = blocks.pop() ?? "";
    for (const block of blocks) {
      const data = block
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).trim())
        .join("");
      if (data !== "") {
        onEvent(JSON.parse(data));
      }
    }
  }
}
