/** Checkpoints: saved states of the project, like the saves of a game. */
import { z } from "zod";
import { defineEditorTool } from "../../mcp/tool-definition.ts";

/** Going back reads the whole project and reloads the open scenes. */
const GO_BACK_TIMEOUT_SECONDS = 120;

export const saveCheckpointTool = defineEditorTool({
  name: "save_checkpoint",
  title: "Save a checkpoint",
  description: [
    "Saves how the project is now, like saving a game: scripts, scenes (also changes not saved to disk yet), resources and settings. It stays until somebody deletes it, also after Godot is closed.",
    "Use it when something works, and before a big or risky change. Godot Wingman also saves by itself every few minutes while something changes, and before every run of the game.",
    "Images, sounds and models are not included.",
    'Example: {"name": "Boss fight works"}.',
  ].join("\n"),
  inputShape: {
    name: z
      .string()
      .min(1)
      .max(200)
      .describe(
        "What works now, in the person's words, in one short line. They pick a checkpoint by this name.",
      ),
  },
  access: "write",
  editorMethod: "save_checkpoint",
  timeoutSeconds: 60,
});

export const listCheckpointsTool = defineEditorTool({
  name: "list_checkpoints",
  title: "List the checkpoints",
  description:
    "The saved checkpoints of this project, newest first: id, name, who made it, when, and the first files that changed since the checkpoint before it. kind is manual (saved by the person or an AI), auto (saved by itself every few minutes) or run (saved by itself before the game started). The newest 10 auto and 10 run ones are kept.",
  inputShape: {},
  access: "read",
  editorMethod: "list_checkpoints",
});

export const goBackToCheckpointTool = defineEditorTool({
  name: "go_back_to_checkpoint",
  title: "Go back to a checkpoint",
  description: [
    "Puts the project back to how it was at a checkpoint: changed files get their old content, text files made later are deleted, open scenes are reloaded. The person's own work since then is taken back too, so they are always asked first.",
    "How the project is now is saved as a checkpoint first (saved_first in the answer), so going back can be undone.",
    "Only use it when the person wants to go back. To repair one mistake, change that file instead.",
  ].join("\n"),
  inputShape: { checkpoint_id: z.number().int().describe("The id from list_checkpoints.") },
  access: "write",
  destructive: true,
  alwaysAsk: true,
  editorMethod: "go_back_to_checkpoint",
  timeoutSeconds: GO_BACK_TIMEOUT_SECONDS,
});
