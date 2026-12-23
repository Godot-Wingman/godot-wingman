/**
 * `godot-wingman setup`: adds Godot Wingman to the AI apps installed on this computer, so
 * the person does not have to edit configuration files by hand.
 *
 * For each app that is installed, the godot-wingman entry is added, or
 * changed when it starts Godot Wingman in another way (for example the old executable
 * instead of the small bundle run by Bun). A copy of the file is saved next to it first
 * (".before-godot-wingman"). Claude Code is set up with its own `claude mcp` commands.
 * VS Code is set up per project: with a project folder it gets .vscode/mcp.json there,
 * otherwise it is only explained.
 *
 * The Configure buttons in the editor panel use the same code: they ask for the state of
 * every app without changing anything (`checkOnly`), and set up one app (`onlyClientId`).
 */
import { existsSync, readdirSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { ServerLaunchCommand } from "../installation.ts";
import { getOperatingSystemDataDirectory } from "../paths.ts";
import { PRODUCT_NAME } from "../product.ts";

export interface SetupStep {
  /** Short name used by `setup --client`, like "claude-desktop". */
  id: string;
  client: string;
  /**
   * "added", "updated", "already set up", "skipped" (not installed) or "failed".
   * With `checkOnly`: "would add" or "would update" instead of "added" or "updated".
   */
  outcome: string;
  detail: string;
}

/** The apps that setup knows, in the order they are set up and shown. */
export const AI_CLIENTS = [
  { id: "codex", name: "Codex" },
  { id: "claude-desktop", name: "Claude Desktop" },
  { id: "cursor", name: "Cursor" },
  { id: "windsurf", name: "Windsurf" },
  { id: "antigravity", name: "Antigravity" },
  { id: "kimi-code", name: "Kimi Code" },
  { id: "qwen-code", name: "Qwen Code" },
  { id: "grok-build", name: "Grok Build" },
  { id: "hermes", name: "Hermes Agent" },
  { id: "claude-code", name: "Claude Code" },
  { id: "vscode", name: "VS Code (Copilot)" },
] as const;

export type AiClientId = (typeof AI_CLIENTS)[number]["id"];

export function isAiClientId(text: string): text is AiClientId {
  return AI_CLIENTS.some((client) => client.id === text);
}

interface JsonClient {
  id: AiClientId;
  name: string;
  /**
   * Paths that exist only while the app is installed: its program folder, or a file it
   * writes on first use. A bare settings folder is not enough, because it stays after the
   * app is removed, and other apps create the same folders (Antigravity creates ~/.gemini
   * and ~/.codeium/windsurf).
   */
  installedMarkers: string[];
  /** The app's command; when it is on the PATH, the app is installed. */
  commandName?: string;
  configFile: string;
  /** Key of the server list in the JSON file. */
  serversKey: string;
  /** Keys a new entry needs besides command and args, like VS Code's "type". */
  extraEntryKeys?: Record<string, string>;
}

export interface SetupOptions {
  /** What the AI apps should run: the executable, or Bun with the bundle. */
  launch: ServerLaunchCommand;
  homeDirectory?: string;
  applicationDataDirectory?: string;
  /** %LOCALAPPDATA% on Windows, where Microsoft Store apps keep their files. */
  localApplicationDataDirectory?: string;
  /** Runs `claude mcp ...`; returns the exit code, or null without Claude Code. Replaced in tests. */
  runClaudeCommand?: (commandArguments: string[]) => Promise<number | null>;
  /** Finds a command on the PATH; returns null when it is not there. Replaced in tests. */
  findCommand?: (commandName: string) => string | null;
  /** The folders an app named like this is installed to. Replaced in tests. */
  findProgramFolders?: (applicationName: string) => string[];
  /** Environment variables (KIMI_CODE_HOME, HERMES_HOME). Replaced in tests. */
  environment?: Record<string, string | undefined>;
  /** Set up only this app. */
  onlyClientId?: AiClientId;
  /** Report what would change, without changing anything. */
  checkOnly?: boolean;
  /** The Godot project folder; VS Code is set up there, in .vscode/mcp.json. */
  projectPath?: string;
}

/** The "command" and "args" entries of a settings file; "args" only when there are any. */
interface LaunchEntry {
  command: string;
  args?: string[];
}

export async function setUpAiClients(options: SetupOptions): Promise<SetupStep[]> {
  const home = options.homeDirectory ?? homedir();
  const applicationData = options.applicationDataDirectory ?? getOperatingSystemDataDirectory();
  const findCommand = options.findCommand ?? ((commandName: string) => Bun.which(commandName));
  const findProgramFolders =
    options.findProgramFolders ?? ((applicationName: string) => listProgramFolders(applicationName, home));
  const launchEntry = describeLaunch(options.launch);
  const checkOnly = options.checkOnly === true;

  const claudeDesktopFolder =
    process.platform === "linux"
      ? join(home, ".config", "Claude")
      : (findMicrosoftStoreClaudeFolder(options.localApplicationDataDirectory ?? process.env.LOCALAPPDATA) ??
        join(applicationData, "Claude"));
  const cursorConfigFile = join(home, ".cursor", "mcp.json");
  const windsurfConfigFile = join(home, ".codeium", "windsurf", "mcp_config.json");
  // https://antigravity.google/docs/mcp (global file; "agy" is its command)
  const antigravityConfigFile = join(home, ".gemini", "config", "mcp_config.json");
  // https://www.kimi.com/code/docs/en/kimi-code-cli/customization/mcp (KIMI_CODE_HOME moves the folder)
  const kimiConfigFile = join(
    (options.environment ?? process.env).KIMI_CODE_HOME ?? join(home, ".kimi-code"),
    "mcp.json",
  );
  // https://qwenlm.github.io/qwen-code-docs/en/users/features/mcp/ (user scope is the default)
  const qwenConfigFile = join(home, ".qwen", "settings.json");
  const jsonClients: JsonClient[] = [
    {
      id: "claude-desktop",
      name: "Claude Desktop",
      installedMarkers: [claudeDesktopFolder],
      configFile: join(claudeDesktopFolder, "claude_desktop_config.json"),
      serversKey: "mcpServers",
    },
    {
      id: "cursor",
      name: "Cursor",
      installedMarkers: [cursorConfigFile, ...findProgramFolders("Cursor")],
      commandName: "cursor",
      configFile: cursorConfigFile,
      serversKey: "mcpServers",
    },
    {
      id: "windsurf",
      name: "Windsurf",
      installedMarkers: [windsurfConfigFile, ...findProgramFolders("Windsurf")],
      commandName: "windsurf",
      configFile: windsurfConfigFile,
      serversKey: "mcpServers",
    },
    {
      id: "antigravity",
      name: "Antigravity",
      // Only its own file counts: the ~/.gemini folder can be left behind by other apps.
      installedMarkers: [antigravityConfigFile],
      commandName: "agy",
      configFile: antigravityConfigFile,
      serversKey: "mcpServers",
    },
    {
      id: "kimi-code",
      name: "Kimi Code",
      installedMarkers: [kimiConfigFile],
      commandName: "kimi",
      configFile: kimiConfigFile,
      serversKey: "mcpServers",
    },
    {
      id: "qwen-code",
      name: "Qwen Code",
      installedMarkers: [qwenConfigFile],
      commandName: "qwen",
      configFile: qwenConfigFile,
      serversKey: "mcpServers",
    },
  ];
  const findJsonClient = (clientId: AiClientId): JsonClient => {
    const client = jsonClients.find((candidate) => candidate.id === clientId);
    if (client === undefined) {
      throw new Error(`No JSON settings file is known for ${clientId}`);
    }
    return client;
  };
  const isInstalled = (client: JsonClient) =>
    client.installedMarkers.some((marker) => existsSync(marker)) ||
    (client.commandName !== undefined && findCommand(client.commandName) !== null);
  const setUpWhenInstalled = async (client: JsonClient): Promise<SetupStep> =>
    isInstalled(client)
      ? await setUpJsonClient(client, launchEntry, checkOnly)
      : { id: client.id, client: client.name, outcome: "skipped", detail: "not installed" };

  const environment = options.environment ?? process.env;
  // https://docs.grok.com/build/features/mcp-servers (xAI's Grok Build; user scope)
  const grokConfigFile = join(home, ".grok", "config.toml");
  const hermesConfigFile = findHermesConfigFile(
    home,
    environment,
    options.localApplicationDataDirectory ?? process.env.LOCALAPPDATA,
  );

  const setUpClient: Record<AiClientId, () => Promise<SetupStep>> = {
    codex: () =>
      existsSync(join(home, ".codex"))
        ? setUpTomlClient(
            { id: "codex", name: "Codex" },
            join(home, ".codex", "config.toml"),
            launchEntry,
            checkOnly,
            // Opening the editor and importing a project can take longer than Codex's
            // default 60 seconds per tool call.
            ["tool_timeout_sec = 300"],
          )
        : Promise.resolve({ id: "codex", client: "Codex", outcome: "skipped", detail: "not installed" }),
    "grok-build": () =>
      existsSync(grokConfigFile) || findCommand("grok") !== null
        ? setUpTomlClient(
            { id: "grok-build", name: "Grok Build" },
            grokConfigFile,
            launchEntry,
            checkOnly,
            [],
          )
        : Promise.resolve({
            id: "grok-build",
            client: "Grok Build",
            outcome: "skipped",
            detail: "not installed",
          }),
    hermes: () =>
      existsSync(hermesConfigFile) || findCommand("hermes") !== null
        ? setUpHermes(hermesConfigFile, launchEntry, checkOnly)
        : Promise.resolve({
            id: "hermes",
            client: "Hermes Agent",
            outcome: "skipped",
            detail: "not installed",
          }),
    "claude-desktop": () => setUpWhenInstalled(findJsonClient("claude-desktop")),
    cursor: () => setUpWhenInstalled(findJsonClient("cursor")),
    windsurf: () => setUpWhenInstalled(findJsonClient("windsurf")),
    antigravity: () => setUpWhenInstalled(findJsonClient("antigravity")),
    "kimi-code": () => setUpWhenInstalled(findJsonClient("kimi-code")),
    "qwen-code": () => setUpWhenInstalled(findJsonClient("qwen-code")),
    "claude-code": () => setUpClaudeCode(options),
    vscode: async () => {
      const projectPath = options.projectPath;
      if (projectPath === undefined) {
        return {
          id: "vscode",
          client: "VS Code (Copilot)",
          outcome: "skipped",
          detail: `VS Code is set up per project: add .vscode/mcp.json with ${JSON.stringify({
            servers: { [PRODUCT_NAME]: { type: "stdio", ...launchEntry } },
          })}`,
        };
      }
      return await setUpWhenInstalled({
        id: "vscode",
        name: "VS Code (Copilot)",
        installedMarkers: findProgramFolders("Microsoft VS Code"),
        commandName: "code",
        configFile: join(projectPath, ".vscode", "mcp.json"),
        serversKey: "servers",
        extraEntryKeys: { type: "stdio" },
      });
    },
  };

  const steps: SetupStep[] = [];
  for (const client of AI_CLIENTS) {
    if (options.onlyClientId === undefined || options.onlyClientId === client.id) {
      steps.push(await setUpClient[client.id]());
    }
  }
  return steps;
}

function describeLaunch(launch: ServerLaunchCommand): LaunchEntry {
  const command = toForwardSlashes(launch.command);
  return launch.args.length > 0 ? { command, args: launch.args.map(toForwardSlashes) } : { command };
}

/** The options the server itself takes (main.ts). */
const SERVER_OPTION_PATTERN = /^--(mode|toolsets|project|images|no-update-check)(=|$)/;

/**
 * The server options (like "--mode", "confirm") of an existing entry: everything from the
 * first one on. What comes before only starts the program (a bundle, "run main.ts"), so
 * switching between the ways to start it keeps the options and nothing else.
 */
function findServerOptions(existingArguments: unknown): string[] {
  if (!Array.isArray(existingArguments)) {
    return [];
  }
  const texts = existingArguments.filter((argument): argument is string => typeof argument === "string");
  const firstOption = texts.findIndex((argument) => SERVER_OPTION_PATTERN.test(argument));
  return firstOption === -1 ? [] : texts.slice(firstOption);
}

function withServerOptions(launchEntry: LaunchEntry, serverOptions: string[]): LaunchEntry {
  const allArguments = [...(launchEntry.args ?? []), ...serverOptions];
  return allArguments.length > 0
    ? { command: launchEntry.command, args: allArguments }
    : { command: launchEntry.command };
}

/**
 * The settings folder of the packaged (MSIX) Claude Desktop on Windows. Packaged apps get
 * their own copy of %APPDATA%, so this version reads its settings from
 * %LOCALAPPDATA%\Packages\Claude_<id>\LocalCache\Roaming\Claude instead
 * (https://github.com/anthropics/claude-code/issues/26073).
 */
function findMicrosoftStoreClaudeFolder(localApplicationData: string | undefined): string | undefined {
  if (process.platform !== "win32" || localApplicationData === undefined) {
    return undefined;
  }
  const packagesFolder = join(localApplicationData, "Packages");
  if (!existsSync(packagesFolder)) {
    return undefined;
  }
  return readdirSync(packagesFolder)
    .filter((folderName) => folderName.startsWith("Claude_"))
    .map((folderName) => join(packagesFolder, folderName, "LocalCache", "Roaming", "Claude"))
    .find((folder) => existsSync(folder));
}

/** Where desktop apps install themselves: per user on Windows, the Applications folders on macOS. */
function listProgramFolders(applicationName: string, home: string): string[] {
  if (process.platform === "win32") {
    const localApplicationData = process.env.LOCALAPPDATA ?? join(home, "AppData", "Local");
    return [join(localApplicationData, "Programs", applicationName)];
  }
  if (process.platform === "darwin") {
    return [
      join("/Applications", `${applicationName}.app`),
      join(home, "Applications", `${applicationName}.app`),
    ];
  }
  // On Linux the command on the PATH is the sign.
  return [];
}

async function setUpJsonClient(
  client: JsonClient,
  launchEntry: LaunchEntry,
  checkOnly: boolean,
): Promise<SetupStep> {
  let configuration: Record<string, unknown> = {};
  if (existsSync(client.configFile)) {
    const text = await readFile(client.configFile, "utf8");
    try {
      configuration = text.trim() === "" ? {} : (JSON.parse(text) as Record<string, unknown>);
    } catch {
      return {
        id: client.id,
        client: client.name,
        outcome: "failed",
        detail: `${client.configFile} is not plain JSON (comments?), so it was not changed. Add the entry by hand (see docs/INSTALL.md).`,
      };
    }
  }
  const servers = (configuration[client.serversKey] ?? {}) as Record<string, unknown>;
  const existingEntry = servers[PRODUCT_NAME] as Record<string, unknown> | undefined;
  const wantedEntry = withServerOptions(launchEntry, findServerOptions(existingEntry?.args));
  if (
    existingEntry !== undefined &&
    existingEntry.command === wantedEntry.command &&
    JSON.stringify(existingEntry.args ?? []) === JSON.stringify(wantedEntry.args ?? [])
  ) {
    return { id: client.id, client: client.name, outcome: "already set up", detail: client.configFile };
  }
  if (checkOnly) {
    return {
      id: client.id,
      client: client.name,
      outcome: existingEntry === undefined ? "would add" : "would update",
      detail: client.configFile,
    };
  }
  // Other keys of an existing entry (env, timeout...) are kept.
  const { args: _previousArguments, ...keptKeys } = existingEntry ?? {};
  servers[PRODUCT_NAME] = { ...client.extraEntryKeys, ...keptKeys, ...wantedEntry };
  configuration[client.serversKey] = servers;
  await saveWithBackup(client.configFile, `${JSON.stringify(configuration, null, 2)}\n`);
  return {
    id: client.id,
    client: client.name,
    outcome: existingEntry === undefined ? "added" : "updated",
    detail: client.configFile,
  };
}

/**
 * Apps with a TOML file and `[mcp_servers.<name>]` sections: Codex and Grok Build. A new
 * section gets `extraLines` after the command (Codex's longer tool timeout).
 */
async function setUpTomlClient(
  client: { id: AiClientId; name: string },
  configFile: string,
  launchEntry: LaunchEntry,
  checkOnly: boolean,
  extraLines: string[],
): Promise<SetupStep> {
  const step = (outcome: string, detail: string): SetupStep => ({
    id: client.id,
    client: client.name,
    outcome,
    detail,
  });
  const text = existsSync(configFile) ? await readFile(configFile, "utf8") : "";
  const describeInToml = (entry: LaunchEntry) => {
    const lines = [`command = "${entry.command}"`];
    if (entry.args) {
      lines.push(`args = [${entry.args.map((argument) => `"${argument}"`).join(", ")}]`);
    }
    return lines;
  };

  const header = new RegExp(`^\\[mcp_servers\\.["']?${PRODUCT_NAME}["']?\\][^\\n]*\\n?`, "m").exec(text);
  if (header) {
    // Replace only the command and args lines of the existing section.
    const bodyStart = header.index + header[0].length;
    const nextSectionOffset = text.slice(bodyStart).search(/^\[/m);
    const bodyEnd = nextSectionOffset === -1 ? text.length : bodyStart + nextSectionOffset;
    const bodyLines = text.slice(bodyStart, bodyEnd).split("\n");
    const isLaunchLine = (line: string) => /^(command|args)\s*=/.test(line.trim());
    const currentLaunchLines = bodyLines.filter(isLaunchLine).map((line) => line.trim());
    const currentArguments = [
      ...(currentLaunchLines.find((line) => line.startsWith("args"))?.matchAll(/"((?:[^"\\]|\\.)*)"/g) ?? []),
    ].map((match) => match[1] ?? "");
    const launchLines = describeInToml(withServerOptions(launchEntry, findServerOptions(currentArguments)));
    // A section written by an older version may lack them; a value the person chose stays.
    const missingLines = extraLines.filter((extraLine) => {
      const key = extraLine.split("=")[0]?.trim() ?? "";
      return !bodyLines.some((line) => line.split("=")[0]?.trim() === key);
    });
    if (currentLaunchLines.join("\n") === launchLines.join("\n") && missingLines.length === 0) {
      return step("already set up", configFile);
    }
    if (checkOnly) {
      return step("would update", configFile);
    }
    const newBody = [
      ...launchLines,
      ...missingLines,
      ...bodyLines.filter((line) => !isLaunchLine(line)),
    ].join("\n");
    await saveWithBackup(configFile, text.slice(0, bodyStart) + newBody + text.slice(bodyEnd));
    return step("updated", configFile);
  }
  if (checkOnly) {
    return step("would add", configFile);
  }

  const section = [`[mcp_servers.${PRODUCT_NAME}]`, ...describeInToml(launchEntry), ...extraLines, ""].join(
    "\n",
  );
  const separator = text === "" || text.endsWith("\n\n") ? "" : text.endsWith("\n") ? "\n" : "\n\n";
  await saveWithBackup(configFile, `${text}${separator}${section}`);
  return step("added", configFile);
}

/**
 * Hermes Agent's config.yaml (https://hermesagent.com/docs/reference/mcp-config-reference):
 * $HERMES_HOME when set; on native Windows %LOCALAPPDATA%\hermes (the home folder's
 * .hermes when only that one exists); elsewhere ~/.hermes.
 */
function findHermesConfigFile(
  home: string,
  environment: Record<string, string | undefined>,
  localApplicationData: string | undefined,
): string {
  if (environment.HERMES_HOME) {
    return join(environment.HERMES_HOME, "config.yaml");
  }
  const homeConfigFile = join(home, ".hermes", "config.yaml");
  if (process.platform === "win32" && localApplicationData !== undefined) {
    const windowsConfigFile = join(localApplicationData, "hermes", "config.yaml");
    return existsSync(homeConfigFile) && !existsSync(windowsConfigFile) ? homeConfigFile : windowsConfigFile;
  }
  return homeConfigFile;
}

/**
 * Adds the entry under `mcp_servers` in Hermes Agent's YAML file. The file is changed as
 * text, so the person's comments and layout stay; the result is parsed again, and when it
 * does not hold exactly the wanted entry and the old servers, nothing is written.
 * (`hermes mcp add` asks questions, so it cannot be run from here.)
 */
async function setUpHermes(
  configFile: string,
  launchEntry: LaunchEntry,
  checkOnly: boolean,
): Promise<SetupStep> {
  const step = (outcome: string, detail: string): SetupStep => ({
    id: "hermes",
    client: "Hermes Agent",
    outcome,
    detail,
  });
  const byHand = `${configFile} could not be changed safely. Add the entry by hand (see docs/INSTALL.md).`;
  const text = existsSync(configFile) ? await readFile(configFile, "utf8") : "";
  const before = parseHermesServers(text);
  if (before === null) {
    return step("failed", byHand);
  }
  const existingEntry = before[PRODUCT_NAME] as Record<string, unknown> | undefined;
  const wantedEntry = withServerOptions(launchEntry, findServerOptions(existingEntry?.args));
  const matchesWanted = (entry: Record<string, unknown> | undefined) =>
    entry !== undefined &&
    entry.command === wantedEntry.command &&
    JSON.stringify(entry.args ?? []) === JSON.stringify(wantedEntry.args ?? []);
  if (matchesWanted(existingEntry)) {
    return step("already set up", configFile);
  }
  if (checkOnly) {
    return step(existingEntry === undefined ? "would add" : "would update", configFile);
  }
  const newText = writeHermesEntry(text, wantedEntry);
  const after = newText === null ? null : parseHermesServers(newText);
  const keptOtherServers =
    after !== null && Object.keys(before).every((name) => name === PRODUCT_NAME || name in after);
  if (
    newText === null ||
    after === null ||
    !keptOtherServers ||
    !matchesWanted(after[PRODUCT_NAME] as Record<string, unknown> | undefined)
  ) {
    return step("failed", byHand);
  }
  await saveWithBackup(configFile, newText);
  return step(existingEntry === undefined ? "added" : "updated", configFile);
}

/** The `mcp_servers` map of a Hermes config; null when the YAML cannot be read. */
function parseHermesServers(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = text.trim() === "" ? {} : Bun.YAML.parse(text);
    if (parsed === null || parsed === undefined) {
      return {};
    }
    if (typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const servers = (parsed as Record<string, unknown>).mcp_servers;
    if (servers === null || servers === undefined) {
      return {};
    }
    return typeof servers === "object" && !Array.isArray(servers)
      ? (servers as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** The YAML text with our entry added or its command and args replaced; null when unsure. */
function writeHermesEntry(text: string, entry: LaunchEntry): string | null {
  const keyLines = (indent: string) => [
    `${indent}command: ${JSON.stringify(entry.command)}`,
    ...(entry.args ? [`${indent}args: ${JSON.stringify(entry.args)}`] : []),
  ];
  const lines = text === "" ? [] : text.replace(/\r\n/g, "\n").split("\n");
  const indentOf = (line: string) => /^[ \t]*/.exec(line)?.[0] ?? "";
  const isContent = (line: string) => line.trim() !== "" && !line.trim().startsWith("#");

  const headerIndex = lines.findIndex((line) => /^mcp_servers:\s*(#.*)?$/.test(line));
  if (headerIndex === -1) {
    const inlineIndex = lines.findIndex((line) => /^mcp_servers:/.test(line));
    if (inlineIndex !== -1) {
      // Only an empty inline value ("mcp_servers: {}") is safe to replace.
      if (!/^mcp_servers:\s*(\{\s*\}|null|~)?\s*(#.*)?$/.test(lines[inlineIndex] ?? "")) {
        return null;
      }
      lines.splice(inlineIndex, 1, "mcp_servers:", `  ${PRODUCT_NAME}:`, ...keyLines("    "));
      return lines.join("\n");
    }
    while (lines.length > 0 && lines[lines.length - 1] === "") {
      lines.pop();
    }
    const block = ["mcp_servers:", `  ${PRODUCT_NAME}:`, ...keyLines("    ")];
    return `${[...lines, ...(lines.length > 0 ? [""] : []), ...block].join("\n")}\n`;
  }

  let sectionEnd = headerIndex + 1;
  while (
    sectionEnd < lines.length &&
    !(isContent(lines[sectionEnd] ?? "") && indentOf(lines[sectionEnd] ?? "") === "")
  ) {
    sectionEnd++;
  }
  const firstChild = lines.slice(headerIndex + 1, sectionEnd).find(isContent);
  const childIndent = firstChild === undefined ? "  " : indentOf(firstChild);
  const entryIndex = lines.findIndex(
    (line, index) =>
      index > headerIndex &&
      index < sectionEnd &&
      new RegExp(`^${childIndent}["']?${PRODUCT_NAME}["']?:\\s*(#.*)?$`).test(line),
  );
  if (entryIndex === -1) {
    lines.splice(headerIndex + 1, 0, `${childIndent}${PRODUCT_NAME}:`, ...keyLines(`${childIndent}  `));
    return lines.join("\n");
  }
  let entryEnd = entryIndex + 1;
  while (
    entryEnd < sectionEnd &&
    !(isContent(lines[entryEnd] ?? "") && indentOf(lines[entryEnd] ?? "").length <= childIndent.length)
  ) {
    entryEnd++;
  }
  const body = lines.slice(entryIndex + 1, entryEnd);
  const firstKey = body.find(isContent);
  const keyIndent = firstKey === undefined ? `${childIndent}  ` : indentOf(firstKey);
  // Keep every key except command and args (with their continuation lines).
  const keptLines: string[] = [];
  let skippingIndent: number | null = null;
  for (const line of body) {
    if (skippingIndent !== null && (!isContent(line) || indentOf(line).length > skippingIndent)) {
      if (isContent(line)) continue;
    } else {
      skippingIndent = null;
    }
    if (indentOf(line) === keyIndent && /^(command|args):/.test(line.trim())) {
      skippingIndent = keyIndent.length;
      continue;
    }
    keptLines.push(line);
  }
  lines.splice(entryIndex + 1, entryEnd - entryIndex - 1, ...keyLines(keyIndent), ...keptLines);
  return lines.join("\n");
}

async function setUpClaudeCode(options: SetupOptions): Promise<SetupStep> {
  const runClaudeCommand = options.runClaudeCommand ?? runClaudeCli;
  const step = (outcome: string, detail: string): SetupStep => ({
    id: "claude-code",
    client: "Claude Code",
    outcome,
    detail,
  });
  if (options.checkOnly === true) {
    // `claude mcp get` succeeds when an entry with this name exists.
    const getExitCode = await runClaudeCommand(["mcp", "get", PRODUCT_NAME]);
    if (getExitCode === null) {
      return step("skipped", "not installed (no claude command)");
    }
    return getExitCode === 0
      ? step("already set up", "claude mcp get")
      : step("would add", "claude mcp add --scope user");
  }
  // Server options like "--mode" and environment variables of the entry are the person's
  // choices, so the new entry keeps them.
  const existingEntry = await readClaudeCodeEntry(options);
  const wantedEntry = {
    command: options.launch.command,
    args: [...options.launch.args, ...findServerOptions(existingEntry?.args)],
    env: existingEntry?.env,
  };
  const describeStart = (entry: ClaudeCodeEntry) =>
    JSON.stringify([entry.command, ...(entry.args ?? [])].map(toForwardSlashes));
  if (existingEntry && describeStart(existingEntry) === describeStart(wantedEntry)) {
    return step("already set up", "claude mcp");
  }
  const addEntry = (entry: ClaudeCodeEntry) =>
    runClaudeCommand([
      ...["mcp", "add", "--scope", "user", PRODUCT_NAME],
      ...Object.entries(entry.env ?? {}).flatMap(([name, value]) => ["-e", `${name}=${value}`]),
      ...["--", entry.command, ...(entry.args ?? [])],
    ]);
  // Removing first lets a new install replace an entry that starts it in another way.
  const removeExitCode = await runClaudeCommand(["mcp", "remove", "--scope", "user", PRODUCT_NAME]);
  if (removeExitCode === null) {
    return step("skipped", "not installed (no claude command)");
  }
  if ((await addEntry(wantedEntry)) === 0) {
    return step(removeExitCode === 0 ? "updated" : "added", "claude mcp add --scope user");
  }
  if (existingEntry) {
    await addEntry(existingEntry);
  }
  return step("failed", "claude mcp add did not work; check with: claude mcp list");
}

interface ClaudeCodeEntry {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

/** Our entry in Claude Code's user settings, which `claude mcp add --scope user` writes. */
async function readClaudeCodeEntry(options: SetupOptions): Promise<ClaudeCodeEntry | undefined> {
  const environment = options.environment ?? process.env;
  const folder = environment.CLAUDE_CONFIG_DIR ?? options.homeDirectory ?? homedir();
  try {
    const settings = JSON.parse(await readFile(join(folder, ".claude.json"), "utf8")) as {
      mcpServers?: Record<string, ClaudeCodeEntry>;
    };
    const entry = settings.mcpServers?.[PRODUCT_NAME];
    return typeof entry?.command === "string" ? entry : undefined;
  } catch {
    return undefined;
  }
}

/** Returns null when the claude command is not installed. */
async function runClaudeCli(commandArguments: string[]): Promise<number | null> {
  const claudePath = Bun.which("claude");
  if (!claudePath) {
    return null;
  }
  const claudeProcess = Bun.spawn([claudePath, ...commandArguments], { stdout: "ignore", stderr: "ignore" });
  return await claudeProcess.exited;
}

async function saveWithBackup(filePath: string, content: string): Promise<void> {
  if (existsSync(filePath)) {
    await copyFile(filePath, `${filePath}.before-godot-wingman`);
  }
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, content);
}

/** JSON and TOML both accept forward slashes on Windows, and need no escaping. */
function toForwardSlashes(path: string): string {
  return path.replaceAll("\\", "/");
}
