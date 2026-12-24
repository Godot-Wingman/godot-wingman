/** What the AI is told when the addon in a running editor and this program do not match. */
import { BRIDGE_PROTOCOL_VERSION } from "../product.ts";
import { compareVersions } from "../updates/updates.ts";

/** A short note for get_status when the addon in a running editor is older, newer or incompatible. */
export function describeAddonCompatibility(
  editorAddonVersion: string,
  editorBridgeProtocol: number,
  bundledAddonVersion: string,
): string {
  if (editorBridgeProtocol > BRIDGE_PROTOCOL_VERSION) {
    return `addon ${editorAddonVersion} needs a newer Godot Wingman: update it (update_godot_wingman), then restart the AI app`;
  }
  if (compareVersions(editorAddonVersion, bundledAddonVersion) < 0) {
    return `addon ${editorAddonVersion} is outdated: call install_addon with this project folder before you change anything, it saves open work, updates the addon and restarts Godot`;
  }
  return "";
}

/** Tools that update or only talk; they work with every addon. */
const TOOLS_THAT_NEVER_WAIT = new Set([
  "update_godot_wingman",
  "create_project",
  "reply_to_person",
  "tell_other_ais",
]);

/** After this many stops changes go through: an AI app may not let the AI use install_addon. */
const MAXIMUM_STOPS = 3;

/**
 * Stops changes in a project with an older addon until install_addon was called, with any
 * result (also when it was refused or could not restart Godot now). Some AIs read past the
 * news and the instructions; an answer to their own call they do read.
 */
export class OldAddonStop {
  private readonly stopCountByProject = new Map<string, number>();
  private readonly projectsWithTriedUpdate = new Set<string>();

  constructor(
    private readonly getUsedEditor: () => Promise<{ addonVersion: string; projectPath: string }>,
    private readonly bundledAddonVersion: string,
  ) {}

  async findReasonToWait(toolName: string): Promise<string | null> {
    if (TOOLS_THAT_NEVER_WAIT.has(toolName)) {
      return null;
    }
    const editor = await this.getUsedEditor().catch(() => null);
    if (editor !== null && toolName === "install_addon") {
      this.projectsWithTriedUpdate.add(editor.projectPath);
    }
    if (
      editor === null ||
      this.projectsWithTriedUpdate.has(editor.projectPath) ||
      compareVersions(editor.addonVersion, this.bundledAddonVersion) >= 0
    ) {
      return null;
    }
    const stopCount = this.stopCountByProject.get(editor.projectPath) ?? 0;
    if (stopCount >= MAXIMUM_STOPS) {
      return null;
    }
    this.stopCountByProject.set(editor.projectPath, stopCount + 1);
    return `Nothing was changed yet: the Godot Wingman addon in this project is version ${editor.addonVersion}, older than this program (${this.bundledAddonVersion}). Call install_addon with project_path "${editor.projectPath}" now, then make this change. It saves open work, updates the addon and restarts Godot (about ten seconds); tell the person in one sentence. Only if the person told you not to update, pass person_said_no: true.`;
  }
}

/** The kind of the news below, so that it can be taken back after the update. */
export const OLD_ADDON_NOTICE_KIND = "addon_outdated";

/** News for the AI when it connects to an editor with an older addon; "" when it is not older. */
export function describeOldAddonForNews(
  editor: { addonVersion: string; projectPath: string },
  bundledAddonVersion: string,
  options: { canChange: boolean },
): string {
  if (compareVersions(editor.addonVersion, bundledAddonVersion) >= 0) {
    return "";
  }
  const problem = `The Godot Wingman addon in this project is version ${editor.addonVersion}, this program has ${bundledAddonVersion}. Some tools may not work.`;
  return options.canChange
    ? `${problem} Update it before you go on: tell the person that Godot will restart, then call install_addon with project_path "${editor.projectPath}". It saves open work, updates the addon, restarts Godot and connects again.`
    : `${problem} You may only look in this mode. Tell the person to let you update the addon.`;
}
