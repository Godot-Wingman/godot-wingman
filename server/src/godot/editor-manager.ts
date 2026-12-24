/**
 * Decides which Godot editor the tools talk to, and keeps the connections open.
 *
 * - One editor running: it is used automatically.
 * - Several editors running: the one chosen with select_editor (or launch_editor) is
 *   used; without a choice the tool fails and lists the editors to choose from.
 * - A broken connection is reopened on the next request.
 * - News from the editors (notices) is collected until the next tool result takes it.
 */
import { normalizePathForComparison } from "../paths.ts";
import {
  type ClientDescription,
  DEFAULT_REQUEST_TIMEOUT_MILLISECONDS,
  EditorConnection,
  type EditorNotice,
  EditorRequestError,
} from "./editor-connection.ts";
import {
  type EditorRegistration,
  findRegistrationForProject,
  forgetIfCrashed,
  readEditorRegistrations,
} from "./editor-registry.ts";
import { isRestarting } from "./restart-marker.ts";

const RESTART_WAIT_MILLISECONDS = 45_000;

export class EditorManager {
  /** Open connections, keyed by the editor's process id. */
  private readonly connectionsByProcessId = new Map<number, EditorConnection>();
  private readonly openingByProcessId = new Map<number, Promise<EditorConnection>>();
  private selectedProjectPath: string | null = null;
  private pendingNotices: EditorNotice[] = [];

  constructor(
    private readonly describeClient?: () => ClientDescription,
    private readonly onConnected?: (registration: EditorRegistration) => void,
  ) {}

  listEditors(): Promise<EditorRegistration[]> {
    return readEditorRegistrations();
  }

  get selectedProject(): string | null {
    return this.selectedProjectPath;
  }

  selectProject(projectPath: string | null): void {
    this.selectedProjectPath = projectPath;
  }

  /** Returns an open, authenticated connection to the editor the tools should use. */
  async getConnection(): Promise<EditorConnection> {
    const registration = await this.chooseEditor();
    const existingConnection = this.connectionsByProcessId.get(registration.processId);
    if (existingConnection?.isOpen) {
      return existingConnection;
    }

    // Calls that arrive together share the connection being opened. Without this each one
    // opens its own, and the editor shows one AI several times.
    let opening = this.openingByProcessId.get(registration.processId);
    if (!opening) {
      existingConnection?.close();
      opening = this.openConnection(registration).finally(() => {
        this.openingByProcessId.delete(registration.processId);
      });
      this.openingByProcessId.set(registration.processId, opening);
    }
    return opening;
  }

  private async openConnection(registration: EditorRegistration): Promise<EditorConnection> {
    const connection = new EditorConnection(registration, this.describeClient, (notices) => {
      this.pendingNotices.push(...notices);
    });
    try {
      await connection.open();
    } catch (error) {
      if (await forgetIfCrashed(registration)) {
        // Look again without it: another editor, or a clear "no editor is running".
        return this.getConnection();
      }
      throw error;
    }
    this.connectionsByProcessId.set(registration.processId, connection);
    this.onConnected?.(registration);
    return connection;
  }

  async request<Result = unknown>(
    method: string,
    params: object = {},
    timeoutMilliseconds = DEFAULT_REQUEST_TIMEOUT_MILLISECONDS,
  ): Promise<Result> {
    const connection = await this.getConnection();
    return connection.request<Result>(method, params, timeoutMilliseconds);
  }

  /** News from the server itself (for example a new version), shown like the editor's news. */
  addNotice(kind: string, text: string): void {
    const time = new Date().toTimeString().slice(0, 8);
    this.pendingNotices.push({ time, kind, text });
  }

  /** Takes back news that is no longer true. */
  dropNotices(kind: string): void {
    this.pendingNotices = this.pendingNotices.filter((notice) => notice.kind !== kind);
  }

  /** The news received since the last call, oldest first. Empties the list. */
  takeNotices(): EditorNotice[] {
    const notices = this.pendingNotices;
    this.pendingNotices = [];
    return notices;
  }

  /** The registry entry of the editor the tools use (project folder, Godot executable...). */
  getActiveRegistration(): Promise<EditorRegistration> {
    return this.chooseEditor();
  }

  closeAll(): void {
    for (const opening of this.openingByProcessId.values()) {
      opening.then(
        (connection) => connection.close(),
        () => {},
      );
    }
    for (const connection of this.connectionsByProcessId.values()) {
      connection.close();
    }
    this.connectionsByProcessId.clear();
  }

  /** The running editors. Waits a moment when the wanted one is restarting for an addon update. */
  private async readRegistrationsAfterRestart(): Promise<EditorRegistration[]> {
    const deadline = Date.now() + RESTART_WAIT_MILLISECONDS;
    while (true) {
      const registrations = await readEditorRegistrations();
      const isThere = this.selectedProjectPath
        ? findRegistrationForProject(registrations, this.selectedProjectPath) !== undefined
        : registrations.length > 0;
      if (isThere || !(await isRestarting(this.selectedProjectPath))) {
        return registrations;
      }
      if (Date.now() > deadline) {
        throw new EditorRequestError(
          "EDITOR_RESTARTING",
          "Godot is restarting for an addon update and is not ready yet.",
          "Do not open the project again. Call get_status in a moment.",
        );
      }
      await Bun.sleep(500);
    }
  }

  private async chooseEditor(): Promise<EditorRegistration> {
    const registrations = await this.readRegistrationsAfterRestart();

    if (this.selectedProjectPath) {
      const selectedRegistration = findRegistrationForProject(registrations, this.selectedProjectPath);
      if (selectedRegistration) {
        return selectedRegistration;
      }
      throw new EditorRequestError(
        "SELECTED_EDITOR_NOT_RUNNING",
        `No Godot editor with the addon is running for the selected project '${this.selectedProjectPath}'.`,
        "Start it with launch_editor, or pick another running editor with select_editor.",
      );
    }

    const [onlyRegistration] = registrations;
    if (registrations.length === 1 && onlyRegistration) {
      return onlyRegistration;
    }

    if (registrations.length === 0) {
      throw new EditorRequestError(
        "NO_EDITOR_RUNNING",
        "No Godot editor with the Godot Wingman addon is running.",
        "Call launch_editor with the project folder. It installs the addon if needed and opens the editor.",
      );
    }

    const editorList = registrations
      .map((registration) => `- ${registration.projectName} (${registration.projectPath})`)
      .join("\n");
    throw new EditorRequestError(
      "SEVERAL_EDITORS_RUNNING",
      `Several Godot editors are running:\n${editorList}`,
      "Call select_editor with the project path of the one to use.",
    );
  }
}

export function isSameProject(firstPath: string, secondPath: string): boolean {
  return normalizePathForComparison(firstPath) === normalizePathForComparison(secondPath);
}
