/**
 * Starts a real Godot editor (headless) on a copy of test-project, plus an MCP client
 * connected to our server, so tests exercise the whole chain:
 *   test -> MCP client -> MCP server -> WebSocket -> Godot addon -> editor.
 *
 * Godot is found like in real use (GODOT_PATH, common folders...). When no Godot is
 * available, `startTestEditor` returns null and the tests are skipped.
 */
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  getAddonDirectory,
  getAddonManifestPath,
  installAddon,
} from "../../server/src/addon/addon-installer.ts";
import {
  findRegistrationForProject,
  readEditorRegistrations,
} from "../../server/src/godot/editor-registry.ts";
import { findBestGodotExecutable, getConsoleVariant } from "../../server/src/godot/find-godot-executable.ts";
import { launchEditor, waitForEditorRegistration } from "../../server/src/godot/launch-editor.ts";
import { createMcpServer } from "../../server/src/mcp/create-mcp-server.ts";
import type { PermissionMode } from "../../server/src/mcp/permission-mode.ts";
import { HOME_OVERRIDE_ENVIRONMENT_VARIABLE } from "../../server/src/product.ts";

const repositoryRoot = join(import.meta.dir, "..", "..");

export interface ToolCallOutcome {
  /** All text parts joined, including news from the editor at the end. */
  text: string;
  /** The text parts one by one: the tool's own answer first. */
  texts: string[];
  isError: boolean;
  imageCount: number;
}

/** Another AI application connected to the same editor through its own MCP server. */
export interface OtherAi {
  callTool(name: string, toolArguments?: Record<string, unknown>): Promise<ToolCallOutcome>;
  /** A request to the editor over this AI's own connection. */
  requestEditor<Result = unknown>(method: string, params?: object): Promise<Result>;
  close(): Promise<void>;
}

export interface TestEditor {
  projectPath: string;
  /** The product folder of this test editor (telemetry.json and the editor registry live here). */
  homeDirectory: string;
  /** The first tool answer after connecting, with the news at its end. */
  firstAnswerText: string;
  callTool(name: string, toolArguments?: Record<string, unknown>): Promise<ToolCallOutcome>;
  listToolNames(): Promise<string[]>;
  /** Sends a request straight to the addon, bypassing the tools (for checking editor state). */
  requestEditor<Result = unknown>(method: string, params?: object): Promise<Result>;
  /** Connects a second AI client (its own MCP server) to the same editor. */
  connectOtherAi(clientName: string): Promise<OtherAi>;
  stop(): Promise<void>;
}

export interface StartTestEditorOptions {
  permissionMode?: PermissionMode;
  initialToolsets?: string[];
  confirmationTimeoutSeconds?: number;
  /** Open a real editor window instead of a headless editor (tests/windowed). */
  windowed?: boolean;
  /** Godot to use instead of the best one found (for example the .NET build). */
  godotExecutable?: string;
  /** Keep the one-time telemetry question (it is switched off by default in tests). */
  askTelemetryQuestion?: boolean;
  /** The editor starts with an addon that says it is this version, like in a project not updated yet. */
  olderAddonVersion?: string;
  /** Called with the copied project folder before the editor opens it. */
  prepareProject?: (projectPath: string) => Promise<void>;
}

export async function startTestEditor(options: StartTestEditorOptions = {}): Promise<TestEditor | null> {
  const godot = options.godotExecutable ? { path: options.godotExecutable } : await findBestGodotExecutable();
  if (!godot) {
    console.warn("No Godot executable found (set GODOT_PATH): skipping editor tests.");
    return null;
  }

  const temporaryRoot = await mkdtemp(join(tmpdir(), "godot-wingman-test-"));
  const homeDirectory = join(temporaryRoot, "home");
  const projectPath = join(temporaryRoot, "project");
  await cp(join(repositoryRoot, "test-project"), projectPath, {
    recursive: true,
    filter: (sourcePath) => !/[\\/](\.godot|addons)([\\/]|$)/.test(sourcePath),
  });
  process.env[HOME_OVERRIDE_ENVIRONMENT_VARIABLE] = homeDirectory;
  // Games started by a headless test editor run without a window too (no screen on CI machines).
  if (!options.windowed) {
    const projectFilePath = join(projectPath, "project.godot");
    const projectFileText = await Bun.file(projectFilePath).text();
    await Bun.write(
      projectFilePath,
      `${projectFileText}
[editor]

run/main_run_args="--headless"
`,
    );
  }

  await options.prepareProject?.(projectPath);

  // No telemetry question: its window would block the tests.
  const environment: Record<string, string> = options.askTelemetryQuestion
    ? { [HOME_OVERRIDE_ENVIRONMENT_VARIABLE]: homeDirectory }
    : { [HOME_OVERRIDE_ENVIRONMENT_VARIABLE]: homeDirectory, GODOT_WINGMAN_NO_TELEMETRY: "1" };
  const godotExecutable = getConsoleVariant(godot.path);
  if (options.olderAddonVersion) {
    await openWithOlderAddon(projectPath, options.olderAddonVersion, {
      godotExecutable,
      headless: !options.windowed,
      environment,
    });
  } else {
    await launchEditor({
      projectPath,
      godotExecutable,
      headless: !options.windowed,
      waitSeconds: 180,
      environment,
    });
  }

  const serverOptions = {
    permissionMode: options.permissionMode ?? "full",
    initialToolsets: options.initialToolsets ?? ["core", "scene", "inspector", "script", "project"],
    confirmationTimeoutSeconds: options.confirmationTimeoutSeconds,
  };
  const firstProcessId = await editorProcessIdOf(projectPath);
  const { client, editors, callTool } = await connectAiClient("godot-wingman-tests", serverOptions);
  const otherAis: OtherAi[] = [];
  let firstAnswerText = "";

  // The editor reopens the main scene a moment after the addon is ready; wait for it so
  // the first test does not run against an empty editor.
  for (let attempt = 0; attempt < 40; attempt++) {
    const stateResult = await client.callTool({ name: "get_editor_state", arguments: {} });
    const stateTexts = (stateResult.content as { text?: string }[]).map((part) => part.text ?? "");
    firstAnswerText ||= stateTexts.join("\n");
    const stateText = stateTexts[0] ?? "{}";
    if ((JSON.parse(stateText) as { edited_scene?: string | null }).edited_scene) {
      break;
    }
    await Bun.sleep(250);
  }

  return {
    projectPath,
    homeDirectory,
    firstAnswerText,
    callTool,
    requestEditor(method, params = {}) {
      return editors.request(method, params);
    },
    async connectOtherAi(clientName) {
      const otherClient = await connectAiClient(clientName, serverOptions);
      const otherAi: OtherAi = {
        callTool: otherClient.callTool,
        requestEditor(method, params = {}) {
          return otherClient.editors.request(method, params);
        },
        async close() {
          otherClient.editors.closeAll();
          await otherClient.client.close();
        },
      };
      otherAis.push(otherAi);
      return otherAi;
    },
    async listToolNames() {
      const { tools } = await client.listTools();
      return tools.map((tool) => tool.name);
    },
    async stop() {
      for (const otherAi of otherAis) {
        await otherAi.close();
      }
      editors.closeAll();
      await client.close();
      // Read now: a test may have restarted the editor.
      const registration = findRegistrationForProject(await readEditorRegistrations(), projectPath);
      const processId = registration?.processId ?? firstProcessId;
      try {
        if (processId !== undefined) process.kill(processId);
      } catch {
        // Already gone.
      }
      // Windows keeps files locked for a moment after the process ends.
      await Bun.sleep(1000);
      await rm(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(
        () => {},
      );
    },
  };
}

async function editorProcessIdOf(projectPath: string): Promise<number | undefined> {
  return findRegistrationForProject(await readEditorRegistrations(), projectPath)?.processId;
}

/** Not with launchEditor, because that updates the addon before it opens Godot. */
async function openWithOlderAddon(
  projectPath: string,
  version: string,
  options: { godotExecutable: string; headless: boolean; environment: Record<string, string> },
): Promise<void> {
  await installAddon(projectPath);
  await rm(getAddonManifestPath(projectPath), { force: true });
  const pluginConfigFile = join(getAddonDirectory(projectPath), "plugin.cfg");
  const pluginConfigText = await Bun.file(pluginConfigFile).text();
  await Bun.write(pluginConfigFile, pluginConfigText.replace(/^version=.*$/m, `version="${version}"`));
  const editorProcess = Bun.spawn(
    [options.godotExecutable, ...(options.headless ? ["--headless"] : []), "--editor", "--path", projectPath],
    { env: { ...process.env, ...options.environment }, stdout: "ignore", stderr: "ignore" },
  );
  editorProcess.unref();
  const registration = await waitForEditorRegistration(projectPath, 180);
  if (!registration) {
    throw new Error("The test editor with the older addon did not start.");
  }
}

/** An MCP server of ours plus an MCP client talking to it, like one AI application. */
async function connectAiClient(clientName: string, serverOptions: Parameters<typeof createMcpServer>[0]) {
  const { server, editors } = createMcpServer(serverOptions);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: clientName, version: "0.0.0" });
  await client.connect(clientTransport);
  async function callTool(
    name: string,
    toolArguments: Record<string, unknown> = {},
  ): Promise<ToolCallOutcome> {
    const result = await client.callTool({ name, arguments: toolArguments }, undefined, {
      timeout: 120_000,
    });
    const content = (result.content ?? []) as { type: string; text?: string }[];
    const texts = content.filter((item) => item.type === "text").map((item) => item.text ?? "");
    return {
      text: texts.join("\n"),
      texts,
      isError: result.isError === true,
      imageCount: content.filter((item) => item.type === "image").length,
    };
  }
  return { client, editors, callTool };
}

/** Parses the JSON answer of a tool (its first text part; news may follow it). */
export function parseJson<Shape = Record<string, unknown>>(outcome: ToolCallOutcome): Shape {
  return JSON.parse(outcome.texts[0] ?? outcome.text) as Shape;
}
