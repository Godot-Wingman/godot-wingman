/**
 * Writes docs/TOOLS.md: every tool, grouped by toolset, taken straight from the code so the
 * list cannot drift. Run it with `bun run scripts/generate-tools-doc.ts` after adding or
 * changing a tool.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { DEFAULT_TOOLSET_NAMES } from "../server/src/tools/toolset-profiles.ts";
import { ALL_TOOLSETS } from "../server/src/tools/toolsets.ts";

const outputPath = join(import.meta.dir, "..", "docs", "TOOLS.md");

/** The first sentence of a description, without line breaks, short enough for a table. */
function firstSentence(description: string): string {
  const flat = description.replace(/\s+/g, " ").trim();
  const endIndex = flat.search(/[.!?](\s|$)/);
  const sentence = endIndex === -1 ? flat : flat.slice(0, endIndex + 1);
  return sentence.replace(/\|/g, "\\|");
}

function argumentNames(inputShape: z.ZodRawShape): string {
  const names = Object.entries(inputShape).map(([name, schema]) => {
    const isOptional = (schema as z.ZodType).safeParse(undefined).success;
    return isOptional ? `\`${name}\`?` : `\`${name}\``;
  });
  return names.length === 0 ? "none" : names.join(", ");
}

const totalTools = ALL_TOOLSETS.reduce((sum, toolset) => sum + toolset.tools.length, 0);
const lines: string[] = [];
lines.push("# Tools");
lines.push("");
lines.push(
  `Godot Wingman has ${totalTools} tools in ${ALL_TOOLSETS.length} toolsets. This page is generated from the code (\`bun run scripts/generate-tools-doc.ts\`), so it always matches the version it ships with.`,
);
lines.push("");
lines.push(
  `Only some toolsets are visible at the start, to save the AI's context: ${DEFAULT_TOOLSET_NAMES.map((name) => `\`${name}\``).join(", ")}. The AI turns the others on with \`toggle_toolsets\` when the task needs them, or you start the server with \`--toolsets\`.`,
);
lines.push("");
lines.push(
  "Access: **read** only looks, **write** changes the project or editor (undoable with Ctrl+Z in most cases), **setup** opens the editor. In `read-only` permission mode only read and setup tools are visible. `update_godot_wingman` asks you in every mode. A tool marked destructive can delete or overwrite something that is hard to undo. A `?` after an argument means it is optional.",
);
lines.push("");
lines.push("| Toolset | Tools | On at start |");
lines.push("|---|---|---|");
for (const toolset of ALL_TOOLSETS) {
  const isDefault = toolset.alwaysEnabled || DEFAULT_TOOLSET_NAMES.includes(toolset.name);
  lines.push(
    `| [${toolset.title}](#${toolset.name}) | ${toolset.tools.length} | ${isDefault ? "yes" : "no"} |`,
  );
}
lines.push("");

for (const toolset of ALL_TOOLSETS) {
  lines.push(`## ${toolset.name}`);
  lines.push("");
  lines.push(toolset.description);
  lines.push("");
  lines.push("| Tool | What it does | Arguments | Access |");
  lines.push("|---|---|---|---|");
  for (const tool of toolset.tools) {
    const access = tool.destructive ? `${tool.access}, destructive` : tool.access;
    lines.push(
      `| \`${tool.name}\` | ${firstSentence(tool.description)} | ${argumentNames(tool.inputShape)} | ${access} |`,
    );
  }
  lines.push("");
}

writeFileSync(outputPath, `${lines.join("\n")}`);
console.log(`Wrote ${outputPath}: ${totalTools} tools in ${ALL_TOOLSETS.length} toolsets.`);
