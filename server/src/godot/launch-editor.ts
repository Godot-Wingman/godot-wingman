/**
 * Opens a Godot project in the editor, with the addon installed and enabled,
 * and waits until the addon reports that it is ready.
 */
import { spawn } from "node:child_process";
import { closeSync, existsSync, openSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { type AddonInstallResult, getProjectFilePath, installAddon } from "../addon/addon-installer.ts";
import { getProductHomeDirectory } from "../paths.ts";
import { updateSettings } from "../settings.ts";
import {
  type EditorRegistration,
  findRegistrationForProject,
  forgetIfCrashed,
  readEditorRegistrations,
} from "./editor-registry.ts";
import { findBestGodotExecutable, getWindowedVariant } from "./find-godot-executable.ts";
import { isKilledWithParentApp, startOutsideJob } from "./leave-job.ts";
import { isRestarting } from "./restart-marker.ts";

const REGISTRY_POLL_INTERVAL_MILLISECONDS = 500;

export interface LaunchEditorOptions {
  projectPath: string;
  godotExecutable?: string;
  /** Run without a window. Useful for automation and tests; screenshots do not work. */
  headless?: boolean;
  /** The first start of a big project imports every asset and can take minutes. */
  waitSeconds?: number;
  extraArguments?: string[];
  /** Set by the restart itself; everybody else waits for it (restart-marker.ts). */
  isRestart?: boolean;
  /** Passed to the Godot process, for example GODOT_WINGMAN_HOME in tests. */
  environment?: Record<string, string>;
}

export interface LaunchEditorResult {
  registration: EditorRegistration;
  alreadyRunning: boolean;
  addonInstall: AddonInstallResult | null;
  godotExecutable: string;
}

export class LaunchEditorError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly hint?: string,
  ) {
    super(message);
    this.name = "LaunchEditorError";
  }
}

export async function launchEditor(options: LaunchEditorOptions): Promise<LaunchEditorResult> {
  const projectPath = resolve(options.projectPath);
  if (!existsSync(getProjectFilePath(projectPath))) {
    throw new LaunchEditorError(
      `'${projectPath}' is not a Godot project (no project.godot).`,
      "NOT_A_PROJECT",
      "Pass the folder that contains project.godot. To start a new game, call create_project.",
    );
  }

  const runningRegistration = findRegistrationForProject(await readEditorRegistrations(), projectPath);
  if (runningRegistration && !(await forgetIfCrashed(runningRegistration))) {
    return {
      registration: runningRegistration,
      alreadyRunning: true,
      addonInstall: null,
      godotExecutable: runningRegistration.godotExecutable,
    };
  }

  if (!options.isRestart && (await isRestarting(projectPath))) {
    // Another AI just updated the addon: opening the project now would open it twice.
    const restartedEditor = await waitForEditorRegistration(projectPath, options.waitSeconds ?? 120);
    if (restartedEditor) {
      return {
        registration: restartedEditor,
        alreadyRunning: true,
        addonInstall: null,
        godotExecutable: restartedEditor.godotExecutable,
      };
    }
    throw new LaunchEditorError(
      "Godot is restarting this project for an addon update and is not ready yet.",
      "EDITOR_RESTARTING",
      "Call get_status in a moment. Big projects need longer.",
    );
  }

  const addonInstall = await installAddon(projectPath);

  const foundExecutable = await findBestGodotExecutable(options.godotExecutable);
  if (!foundExecutable) {
    throw new LaunchEditorError(
      "Could not find Godot on this computer.",
      "GODOT_NOT_FOUND",
      "Pass godot_executable with the full path of the Godot executable, or set the GODOT_PATH environment variable.",
    );
  }
  const godotExecutable = options.headless ? foundExecutable.path : getWindowedVariant(foundExecutable.path);

  const editorArguments = ["--editor", "--path", projectPath, ...(options.extraArguments ?? [])];
  if (options.headless) {
    editorArguments.unshift("--headless");
  }
  // Godot's console output goes to a log file, so startup problems can be explained.
  const logFilePath = join(getProductHomeDirectory(), "logs", `${basename(projectPath) || "project"}.log`);
  await mkdir(dirname(logFilePath), { recursive: true });
  const isStartedOutsideJob =
    (await isKilledWithParentApp()) &&
    startOutsideJob(
      godotExecutable,
      [...editorArguments, "--log-file", logFilePath],
      options.environment ?? {},
    );
  if (!isStartedOutsideJob) {
    const logFileDescriptor = openSync(logFilePath, "w");
    // Detached and unreferenced: the editor keeps running when this server stops.
    const editorProcess = spawn(godotExecutable, editorArguments, {
      detached: true,
      stdio: ["ignore", logFileDescriptor, logFileDescriptor],
      env: { ...process.env, ...options.environment },
    });
    editorProcess.unref();
    closeSync(logFileDescriptor);
  }

  const registration = await waitForEditorRegistration(projectPath, options.waitSeconds ?? 120);
  if (!registration) {
    throw new LaunchEditorError(
      `Godot started but the addon did not report back within ${options.waitSeconds ?? 120} seconds.${await describeLogTail(logFilePath)}`,
      "EDITOR_NOT_READY",
      "The project may still be importing assets: call get_status in a moment. If the editor shows an error, the addon may be disabled in Project Settings > Plugins.",
    );
  }

  await updateSettings({ godotExecutable: foundExecutable.path });
  return { registration, alreadyRunning: false, addonInstall, godotExecutable };
}

/** Waits until an editor of the project reports itself; `exceptProcessId` is one that is closing. */
export async function waitForEditorRegistration(
  projectPath: string,
  waitSeconds: number,
  exceptProcessId?: number,
): Promise<EditorRegistration | null> {
  const deadline = Date.now() + waitSeconds * 1000;
  while (Date.now() < deadline) {
    const registrations = await readEditorRegistrations();
    const registration = findRegistrationForProject(
      registrations.filter((candidate) => candidate.processId !== exceptProcessId),
      projectPath,
    );
    if (registration) {
      return registration;
    }
    await Bun.sleep(REGISTRY_POLL_INTERVAL_MILLISECONDS);
  }
  return null;
}

/** The last lines Godot printed, to explain why the addon did not start. */
async function describeLogTail(logFilePath: string): Promise<string> {
  const LINES_TO_SHOW = 40;
  try {
    const logLines = (await readFile(logFilePath, "utf8")).trim().split("\n");
    const lastLines = logLines.slice(-LINES_TO_SHOW).join("\n");
    return lastLines ? `\nLast lines from Godot (${logFilePath}):\n${lastLines}` : "";
  } catch {
    return "";
  }
}
