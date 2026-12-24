/**
 * Starting Godot so that it outlives the AI app, on Windows.
 *
 * Some apps (Codex, for example) put everything they start in a Windows "job" that is killed
 * when the app closes. A detached process is still in that job, so Godot would vanish together
 * with the app, and unsaved work with it. A process started by Windows itself (WMI) is not.
 */
import { spawnSync } from "node:child_process";

const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION = 9;
const EXTENDED_LIMIT_INFORMATION_SIZE = 144;
const LIMIT_FLAGS_OFFSET = 16;
const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000;

/** True when everything this program starts is killed together with the app that started it. */
export async function isKilledWithParentApp(): Promise<boolean> {
  if (process.platform !== "win32") {
    return false;
  }
  try {
    const { dlopen, ptr } = await import("bun:ffi");
    const kernel = dlopen("kernel32.dll", {
      QueryInformationJobObject: { args: ["ptr", "i32", "ptr", "u32", "ptr"], returns: "i32" },
    });
    const information = new Uint8Array(EXTENDED_LIMIT_INFORMATION_SIZE);
    const succeeded = kernel.symbols.QueryInformationJobObject(
      null,
      JOB_OBJECT_EXTENDED_LIMIT_INFORMATION,
      ptr(information),
      information.length,
      null,
    );
    kernel.close();
    const limitFlags = new DataView(information.buffer).getUint32(LIMIT_FLAGS_OFFSET, true);
    return succeeded !== 0 && (limitFlags & JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE) !== 0;
  } catch {
    return false;
  }
}

/** Starts a program through Windows itself. False when Windows refused; then start it as usual. */
export function startOutsideJob(
  executable: string,
  programArguments: string[],
  environment: Record<string, string | undefined>,
): boolean {
  // The values go in as environment variables, so nothing in a path is read as PowerShell code.
  const script = `
$ErrorActionPreference = 'Stop'
$variables = [string[]](Get-ChildItem Env: | Where-Object { $_.Name -ne 'WINGMAN_COMMAND_LINE' } | ForEach-Object { $_.Name + '=' + $_.Value })
$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ EnvironmentVariables = $variables }
$result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:WINGMAN_COMMAND_LINE; ProcessStartupInformation = $startup }
exit $result.ReturnValue`;
  const commandLine = [executable, ...programArguments].map(quoteWindowsArgument).join(" ");
  const outcome = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    env: { ...process.env, ...environment, WINGMAN_COMMAND_LINE: commandLine },
    stdio: "ignore",
    windowsHide: true,
    timeout: 30_000,
  });
  return outcome.status === 0;
}

/** Quotes one argument the way Windows programs split their command line. */
export function quoteWindowsArgument(argument: string): string {
  return `"${argument.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`;
}
