/**
 * Builds the MCP server: tools (grouped in toolsets), guides as resources, and the
 * instructions the AI receives when it connects.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getBundledAddonVersion } from "../addon/addon-installer.ts";
import type { Billing } from "../billing.ts";
import { ApiDocumentation } from "../docs/api-documentation.ts";
import {
  describeOldAddonForNews,
  OLD_ADDON_NOTICE_KIND,
  OldAddonStop,
} from "../godot/addon-compatibility.ts";
import { EditorManager } from "../godot/editor-manager.ts";
import { readEditorRegistrations } from "../godot/editor-registry.ts";
import {
  findBestGodotExecutable,
  getConsoleVariant,
  readGodotVersion,
} from "../godot/find-godot-executable.ts";
import { GUIDES } from "../guides/guides.ts";
import { PRODUCT_NAME, PRODUCT_VERSION } from "../product.ts";
import { UsageTelemetry } from "../telemetry/telemetry.ts";
import { ALL_TOOLSETS } from "../tools/toolsets.ts";
import { describeAvailableUpdate, findUpdateToAnnounce } from "../updates/updates.ts";
import type { PermissionMode } from "./permission-mode.ts";
import { buildServerInstructions } from "./server-instructions.ts";
import type { ToolContext } from "./tool-definition.ts";
import { type Toolset, ToolsetController } from "./toolset-controller.ts";

export interface CreateServerOptions {
  permissionMode: PermissionMode;
  initialToolsets: string[];
  /** Project to use when several editors are running. */
  preselectedProjectPath?: string;
  /** Replaces the built-in toolsets; used by tests. */
  toolsets?: Toolset[];
  /** How long the approval dialog waits in "confirm" mode; tests make it short. */
  confirmationTimeoutSeconds?: number;
  /** Look for a newer release on GitHub and tell the AI (see updates/updates.ts). */
  checkForUpdates?: boolean;
  /** False: screenshots and attached pictures are not sent, for AIs that cannot see them. Default: true. */
  sendImages?: boolean;
  /** How the person pays for their AI; decides how the AI is told to listen to the chat. Default: subscription. */
  billing?: Billing;
}

export interface CreatedServer {
  server: McpServer;
  editors: EditorManager;
  toolsets: ToolsetController;
  /** Anonymous usage counts; sends nothing unless the person said yes. */
  telemetry: UsageTelemetry;
}

export function createMcpServer(options: CreateServerOptions): CreatedServer {
  const server = new McpServer(
    { name: PRODUCT_NAME, version: PRODUCT_VERSION },
    {
      instructions: buildServerInstructions(options.billing),
      capabilities: { tools: { listChanged: true }, resources: {} },
    },
  );

  // The AI application introduces itself when it connects (MCP "initialize").
  // Wingman AI (the panel's own AI) names itself through the environment: OpenCode would introduce
  // itself as "opencode", like the person's own OpenCode.
  const getAiClientName = () =>
    process.env.GODOT_WINGMAN_APP_NAME || server.server.getClientVersion()?.name || "AI";
  const projectsToldAboutOldAddon = new Set<string>();
  const editors = new EditorManager(
    () => ({ aiClient: getAiClientName(), permissionMode: options.permissionMode }),
    (registration) => {
      const news = describeOldAddonForNews(registration, getBundledAddonVersion(), {
        canChange: options.permissionMode !== "read-only",
      });
      if (news !== "" && !projectsToldAboutOldAddon.has(registration.projectPath)) {
        projectsToldAboutOldAddon.add(registration.projectPath);
        editors.addNotice(OLD_ADDON_NOTICE_KIND, news);
      }
    },
  );
  if (options.preselectedProjectPath) {
    editors.selectProject(options.preselectedProjectPath);
  }
  const oldAddonStop = new OldAddonStop(() => editors.getActiveRegistration(), getBundledAddonVersion());
  // Wingman AI runs inside the editor and cannot restart it, so it is not stopped.
  const mayRestartEditor = !process.env.GODOT_WINGMAN_APP_NAME;
  const docs = new ApiDocumentation(findGodotForDocumentation);

  // The controller needs the context and the context contains the controller,
  // so the context is created lazily, after both exist.
  let toolContext: ToolContext | null = null;
  const availableToolsets = options.toolsets ?? ALL_TOOLSETS;
  const telemetry = new UsageTelemetry({
    getAiClientName,
    getEnabledToolCount: () =>
      toolsets.list().reduce((total, toolset) => total + (toolset.enabled ? toolset.toolNames.length : 0), 0),
    getGodotVersion: async () => {
      const usedEditor = await editors.getActiveRegistration().catch(() => null);
      return (usedEditor ?? (await readEditorRegistrations())[0])?.godotVersion ?? null;
    },
    knownToolNames: () => availableToolsets.flatMap((toolset) => toolset.tools.map((tool) => tool.name)),
  });
  const toolsets = new ToolsetController(
    server,
    availableToolsets,
    options.permissionMode,
    () => {
      toolContext ??= {
        editors,
        docs,
        toolsets,
        permissionMode: options.permissionMode,
        billing: options.billing ?? "subscription",
      };
      return toolContext;
    },
    {
      confirmationTimeoutSeconds: options.confirmationTimeoutSeconds,
      getAiClientName,
      findReasonToWait: mayRestartEditor ? (toolName) => oldAddonStop.findReasonToWait(toolName) : undefined,
      sendImages: options.sendImages,
      telemetry,
    },
  );
  toolsets.registerAll(options.initialToolsets);

  if (options.checkForUpdates) {
    void findUpdateToAnnounce().then((release) => {
      if (release) {
        editors.addNotice("update_available", describeAvailableUpdate(release));
      }
    });
  }

  for (const guide of GUIDES) {
    server.registerResource(
      guide.name,
      `${PRODUCT_NAME}://guides/${guide.name}`,
      { title: guide.title, mimeType: "text/markdown" },
      async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: guide.content }] }),
    );
  }

  return { server, editors, toolsets, telemetry };
}

/**
 * Documentation should match the Godot the person uses: prefer the executable of a
 * running editor, otherwise the best one found on the computer.
 */
async function findGodotForDocumentation(): Promise<{ executable: string; version: string }> {
  const [runningEditor] = await readEditorRegistrations();
  if (runningEditor) {
    return {
      executable: getConsoleVariant(runningEditor.godotExecutable),
      version: runningEditor.godotVersion,
    };
  }
  const foundExecutable = await findBestGodotExecutable();
  if (!foundExecutable) {
    throw new Error(
      "Godot documentation needs a Godot executable, and none was found. Open the project with launch_editor (pass godot_executable if Godot is not found), or set GODOT_PATH.",
    );
  }
  const executable = getConsoleVariant(foundExecutable.path);
  return { executable, version: await readGodotVersion(executable) };
}
