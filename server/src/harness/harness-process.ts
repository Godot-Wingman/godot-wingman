/**
 * Starts a backend program, hands its output over line by line and stops it with everything it started.
 */
import { spawn as spawnChildProcess, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

export interface HarnessProcessOptions {
  command: string[];
  workingDirectory: string;
  environment?: Record<string, string>;
  /** True for a program that is sent more lines later. Otherwise its input is closed at once, because some programs wait for input that never comes. */
  keepInputOpen?: boolean;
  onStdoutLine: (line: string) => void;
  /** Called once when the program ended, with its exit code (null when it was killed). */
  onExit: (exitCode: number | null, errorOutput: string) => void;
}

export interface HarnessProcess {
  /** Sends one line of text to the program's input. */
  writeLine(text: string): void;
  /** Stops the program and every program it started. */
  kill(): void;
  readonly processId: number | undefined;
}

export function startHarnessProcess(options: HarnessProcessOptions): HarnessProcess {
  const [program, ...programArguments] = options.command;
  if (!program) {
    throw new Error("A harness backend needs a command to start.");
  }
  const childProcess = spawnChildProcess(resolveProgramPath(program), programArguments, {
    cwd: options.workingDirectory,
    env: { ...process.env, ...options.environment },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
    // Its own process group on Linux and macOS, so killProcessTree can end the whole group.
    detached: process.platform !== "win32",
  });

  if (!options.keepInputOpen) {
    childProcess.stdin.end();
  }

  let pendingText = "";
  childProcess.stdout.setEncoding("utf8");
  childProcess.stdout.on("data", (chunk: string) => {
    pendingText += chunk;
    let newlineIndex = pendingText.indexOf("\n");
    while (newlineIndex >= 0) {
      const line = pendingText.slice(0, newlineIndex).trim();
      pendingText = pendingText.slice(newlineIndex + 1);
      if (line !== "") {
        options.onStdoutLine(line);
      }
      newlineIndex = pendingText.indexOf("\n");
    }
  });

  // The error output is drained all the time (a full pipe would freeze the program) and only the end is kept.
  let errorOutput = "";
  childProcess.stderr.setEncoding("utf8");
  childProcess.stderr.on("data", (chunk: string) => {
    errorOutput = (errorOutput + chunk).slice(-4000);
  });

  let hasEnded = false;
  const reportEnd = (exitCode: number | null, extraErrorOutput = "") => {
    if (hasEnded) {
      return;
    }
    hasEnded = true;
    if (pendingText.trim() !== "") {
      options.onStdoutLine(pendingText.trim());
    }
    options.onExit(exitCode, (errorOutput + extraErrorOutput).trim());
  };
  childProcess.on("error", (error) => reportEnd(null, error.message));
  childProcess.on("close", (exitCode) => reportEnd(exitCode));

  return {
    processId: childProcess.pid,
    writeLine(text: string) {
      if (!childProcess.stdin.destroyed) {
        childProcess.stdin.write(`${text}\n`);
      }
    },
    kill() {
      killProcessTree(childProcess.pid);
    },
  };
}

/**
 * Finds the file to start. On Windows a program installed with npm is a ".cmd" script that cannot be
 * started directly (and breaks on folder names with an "&"), so the real program next to it is used.
 */
export function resolveProgramPath(program: string): string {
  const foundPath = Bun.which(program) ?? program;
  if (process.platform !== "win32" || !/\.(cmd|bat)$/i.test(foundPath)) {
    return foundPath;
  }
  const shimDirectory = dirname(foundPath);
  const nativeCandidates = [
    join(
      shimDirectory,
      "node_modules",
      "@openai",
      "codex",
      "node_modules",
      "@openai",
      "codex-win32-x64",
      "vendor",
      "x86_64-pc-windows-msvc",
      "bin",
      `${program}.exe`,
    ),
    join(
      shimDirectory,
      "node_modules",
      "@openai",
      "codex",
      "node_modules",
      "@openai",
      "codex-win32-arm64",
      "vendor",
      "aarch64-pc-windows-msvc",
      "bin",
      `${program}.exe`,
    ),
    join(shimDirectory, `${program}.exe`),
  ];
  return nativeCandidates.find((candidate) => existsSync(candidate)) ?? foundPath;
}

/** Ends a program and the programs it started (the AI apps start helper programs of their own). */
export function killProcessTree(processId: number | undefined): void {
  if (processId === undefined) {
    return;
  }
  if (process.platform === "win32") {
    // Waited for: the host ends right after stopping its programs, and must not end first.
    spawnSync("taskkill", ["/PID", String(processId), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
    return;
  }
  try {
    process.kill(-processId, "SIGTERM");
  } catch {
    // Already gone.
  }
}
