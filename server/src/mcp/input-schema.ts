/**
 * Refuses fields a tool does not know. Without this, zod drops them without a word: a tool
 * answers "ok" although it never saw what the AI meant ("parent" instead of "parent_path").
 */
import { z } from "zod";

/** A tool's input: exactly the fields of `shape`. */
export function toStrictInputSchema(shape: z.ZodRawShape): z.ZodObject<z.ZodRawShape> {
  return z.strictObject(shape, {
    error: (issue) =>
      issue.code === "unrecognized_keys" ? describeUnknownFields(issue.keys ?? [], shape) : undefined,
  });
}

/** The names in `input` that `shape` does not have. */
export function findUnknownFields(input: Record<string, unknown>, shape: z.ZodRawShape): string[] {
  return Object.keys(input).filter((name) => !Object.hasOwn(shape, name));
}

export function describeUnknownFields(unknownNames: readonly string[], shape: z.ZodRawShape): string {
  const knownNames = Object.keys(shape);
  const known = knownNames.length > 0 ? `It takes: ${knownNames.join(", ")}.` : "It takes no fields.";
  return `Unknown field ${unknownNames.map((name) => `"${name}"`).join(", ")}, so nothing was done. ${known}`;
}
