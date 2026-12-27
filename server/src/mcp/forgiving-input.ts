/**
 * Reads what an AI sends the way it was meant, before it is checked. Weaker models fill in every
 * field ("start_line": null, "new_parent_path": ""), write numbers as text ("3"), points as "1, 2",
 * and send objects as JSON text. All of these have one possible meaning. Fields a tool does not know
 * are still refused.
 */
import type { z } from "zod";

type Schema = z.core.$ZodType;

/**
 * Optional texts where empty is a value of its own: code to delete, a file to empty, a button
 * without text, a preset without a path.
 */
const FIELDS_THAT_MAY_BE_EMPTY = new Set(["old_text", "new_text", "content", "text", "export_path"]);

export function readForgivingly(input: unknown, shape: z.ZodRawShape): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return input;
  }
  const meantInput: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(input)) {
    const schema = shape[name];
    if (!schema) {
      meantInput[name] = value;
      continue;
    }
    // Only for a field of the tool itself: null inside "properties" empties a property.
    if (value === null && isOptional(schema)) {
      continue;
    }
    const plainSchema = unwrap(schema);
    // An empty path would mean the scene root, and "new_parent_path": "" would move the node there.
    if (value === "" && isOptional(schema) && isText(plainSchema) && !FIELDS_THAT_MAY_BE_EMPTY.has(name)) {
      continue;
    }
    meantInput[name] = readValue(value, plainSchema);
  }
  return meantInput;
}

function readValue(value: unknown, schema: Schema): unknown {
  if (schema._zod.def.type === "array") {
    return readList(value, (schema._zod.def as unknown as { element: Schema }).element);
  }
  if (typeof value !== "string") {
    return value;
  }
  const text = value.trim();
  switch (schema._zod.def.type) {
    case "number":
      return text !== "" && Number.isFinite(Number(text)) ? Number(text) : value;
    case "boolean":
      return text === "true" ? true : text === "false" ? false : value;
    case "object":
    case "record":
      return readJson(text, "{") ?? value;
    default:
      return value;
  }
}

/** Lists come as JSON text, points also as "1, 2", "Vector2(1, 2)" or {"x": 1, "y": 2}. */
function readList(value: unknown, itemSchema: Schema): unknown {
  const text = typeof value === "string" ? value.trim() : "";
  const list = readJson(text, "[") ?? value;
  const itemType = unwrap(itemSchema)._zod.def.type;
  if (itemType === "number") {
    return readNumbers(list) ?? list;
  }
  // One name where several can stand. With a comma it could be several names in one text.
  const isOneName = typeof list === "string" && text !== "" && !/^[[{]/.test(text) && !text.includes(",");
  return isOneName && isText(unwrap(itemSchema)) ? [text] : list;
}

function readNumbers(value: unknown): number[] | undefined {
  let parts: unknown[] = [];
  if (Array.isArray(value)) {
    parts = value;
  } else if (typeof value === "string") {
    const inside = /^(?:(?:Vector[234]i?)?\((.*)\)|([^()]*))$/.exec(value.trim());
    parts = (inside?.[1] ?? inside?.[2] ?? "").split(",");
  } else if (typeof value === "object" && value !== null) {
    const point = value as Record<string, unknown>;
    const names = ["x", "y", "z", "w"].slice(0, Object.keys(point).length);
    parts = names.map((name) => point[name]);
  }
  const numbers = parts.map((part) =>
    typeof part === "string" && part.trim() !== ""
      ? Number(part)
      : typeof part === "number"
        ? part
        : Number.NaN,
  );
  return numbers.length > 0 && numbers.every(Number.isFinite) ? numbers : undefined;
}

function readJson(text: string, start: "[" | "{"): unknown {
  if (!text.startsWith(start)) {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isOptional(schema: Schema): boolean {
  return schema._zod.optin === "optional";
}

function isText(schema: Schema): boolean {
  return schema._zod.def.type === "string" || schema._zod.def.type === "enum";
}

function unwrap(schema: Schema): Schema {
  const definition = schema._zod.def as { type: string; innerType?: Schema };
  return definition.innerType && ["optional", "default", "nullable"].includes(definition.type)
    ? unwrap(definition.innerType)
    : schema;
}
