/**
 * Small settings file remembered between runs (for example which Godot executable
 * worked last time). Reading never fails: a missing or broken file means "no settings".
 *
 * Files are read with node:fs everywhere in the server, not with Bun.file(): in Bun 1.4,
 * reading a missing file that way can end the whole program without a word.
 */
import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { getSettingsFilePath } from "./paths.ts";

const settingsSchema = z.object({
  godotExecutable: z.string().optional(),
  /** How the person pays for their AI, see billing.ts. */
  billing: z.enum(["subscription", "api"]).optional(),
});

export type Settings = z.infer<typeof settingsSchema>;

export async function readSettings(): Promise<Settings> {
  try {
    const fileContent: unknown = JSON.parse(await readFile(getSettingsFilePath(), "utf8"));
    const parsedSettings = settingsSchema.safeParse(fileContent);
    return parsedSettings.success ? parsedSettings.data : {};
  } catch {
    return {};
  }
}

export async function updateSettings(changes: Partial<Settings>): Promise<void> {
  const currentSettings = await readSettings();
  const settingsFilePath = getSettingsFilePath();
  await mkdir(dirname(settingsFilePath), { recursive: true });
  await Bun.write(settingsFilePath, JSON.stringify({ ...currentSettings, ...changes }, null, 2));
}
