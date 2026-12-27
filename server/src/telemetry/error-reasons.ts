/**
 * Says why a tool call failed in a few fixed words, for the usage counts (docs/TELEMETRY.md).
 *
 * Error messages hold names of nodes, files and variables, so no part of a message is ever used.
 * A reason is put together only from words that stand in this file, the fields of our own tools,
 * the names of Godot's own classes and types, and places in Godot Wingman's own code. Examples:
 * "TEXT_NOT_FOUND:edits", "SCRIPT_HAS_ERRORS:function_missing:edits", "INVALID_INPUT:missing:node_path",
 * "INVALID_PROPERTY:no_such_property.Label", "HANDLER_FAILED:handlers/scene_handlers.gd.257".
 */

import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { bundledAddonFiles } from "../addon/addon-files.generated.ts";

/** What the receiver accepts, see telemetry-worker/src/index.ts. */
export const REASON_PATTERN = /^[A-Z][A-Z_]{1,39}(:[A-Za-z0-9_./-]{1,60}){0,3}$/;

const OTHER = "OTHER";

/** Every code of an error of ours. A code that is not here is counted as "OTHER". */
export const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set(
  `
    ABSTRACT_CLASS ACTION_NOT_FOUND ALREADY_CONNECTED ALREADY_EXISTS ALREADY_RUNNING
    ALTERNATIVE_NOT_FOUND ANIMATION_NOT_FOUND AUTOLOAD_NOT_ADDED AUTOLOAD_NOT_FOUND BUILT_IN_ACTION
    BUS_NOT_FOUND CANNOT_DELETE_ROOT CANNOT_DISABLE_SELF CANNOT_DUPLICATE_ROOT CANNOT_MOVE_ROOT
    CELL_OUT_OF_RANGE CHECKPOINT_NOT_SAVED CLASS_NOT_FOUND CONCAVE_ON_MOVING_BODY CONNECTION_CLOSED
    CONNECTION_FROM_OTHER_SCENE CREATE_FAILED DELETE_FAILED EDITOR_CLOSED EDITOR_DISCONNECTED
    EDITOR_NOT_READY EDITOR_NOT_SELECTED EDITOR_RESTARTING EMPTY_CODE EMPTY_IMAGE EMPTY_MESSAGE
    EMPTY_NAME EMPTY_QUERY EXPORT_FAILED EXPRESSION_FAILED FILE_NOT_FOUND FOLDER_NOT_EMPTY
    FOLDER_NOT_FOUND GAME_DID_NOT_CONNECT GODOT_NOT_FOUND GROUP_FROM_OTHER_SCENE HANDLER_FAILED
    INSIDE_CONTAINER INVALID_ACTION INVALID_ARGUMENTS INVALID_ATLAS INVALID_BODY INVALID_BUS
    INVALID_CELL INVALID_CELL_SIZE INVALID_COLOR INVALID_DIMENSION INVALID_EFFECT
    INVALID_EFFECT_INDEX INVALID_EVENT INVALID_EXPRESSION INVALID_EXTENSION INVALID_FILL
    INVALID_INPUT INVALID_INTERPOLATION INVALID_ITEM INVALID_KEY INVALID_KEY_VALUE INVALID_LOOP_MODE
    INVALID_MATERIAL INVALID_METHOD_NAME INVALID_MODE INVALID_NAME INVALID_NODE INVALID_OPERATION
    INVALID_OUTLINE INVALID_PARENT INVALID_PATH INVALID_PLATFORM INVALID_POSITION INVALID_PRESET
    INVALID_PROPERTY INVALID_RANGE INVALID_RECTANGLE INVALID_REGEX INVALID_RENAME INVALID_SEND
    INVALID_SHAPE INVALID_SIZE INVALID_STATE INVALID_TARGET INVALID_TEMPLATE INVALID_TERRAIN_SET
    INVALID_TILE_SIZE INVALID_TRACK INVALID_TRACK_PATH INVALID_TRACK_TYPE INVALID_TRANSFORM
    INVALID_VALUE INVALID_VIEW MASTER_BUS MEMBER_NOT_FOUND METHOD_NOT_FOUND MISSING_NAME
    MISSING_SHADER_TYPE MISSING_TARGET MISSING_TYPE MOVE_FAILED MOVING_BODY_MUST_BE_PARENT
    NAME_IS_A_CLASS NAME_TAKEN NODE_FROM_OTHER_SCENE NODE_NOT_FOUND NOTHING_TO_DELETE NOTHING_TO_DO
    NOTHING_TO_EDIT NOT_AN_ANIMATION_PLAYER NOT_AN_ANIMATION_TREE NOT_AN_AUTOLOAD NOT_AUDIO
    NOT_A_BODY NOT_A_CONTROL NOT_A_NAVIGATION_REGION NOT_A_NODE NOT_A_PROJECT NOT_A_RESOURCE
    NOT_A_SCENE NOT_A_SCRIPT NOT_A_SHADER NOT_A_SHADER_MATERIAL NOT_A_TEXTURE NOT_A_TILEMAP_LAYER
    NOT_A_TILESET NOT_CONNECTED NOT_IMPORTED NOT_SAVABLE NOT_SAVED_HERE NOT_SUPPORTED NOT_TEXT
    NO_ANIMATION_PLAYER NO_CHECKPOINT NO_CSHARP NO_DISPLAY NO_EDITOR_RUNNING NO_EXPORT_PATH
    NO_EXPORT_TEMPLATES NO_FILES NO_ITEMS NO_MAIN_SCENE NO_MATERIAL_PROPERTY NO_MESHES NO_OPEN_SCENE
    NO_PROPERTIES NO_RUN_FUNCTION NO_SCRIPT NO_SETTINGS NO_SHADER NO_SHADER_MATERIAL NO_SHAPES
    NO_SPACE NO_TERRAINS NO_TERRAIN_TILES NO_TILESET OLD_ADDON OLD_TILEMAP_NODE OUTSIDE_PROJECT
    PLUGIN_NOT_FOUND PRESET_NOT_FOUND PROTECTED RESTART_BLOCKED RESTART_TOO_SLOW SAME_POSITION
    SAVE_FAILED SCENE_CHANGED_OUTSIDE SCENE_INSIDE_ITSELF SCENE_NOT_FOUND SCENE_TILE_NOT_FOUND
    SCREEN_NOT_SHOWN SCRIPT_COMPILE_ERROR SCRIPT_HAS_ERRORS SELECTED_EDITOR_NOT_RUNNING
    SEVERAL_CONNECTIONS SEVERAL_EDITORS_RUNNING SEVERAL_WAYS_TO_EDIT SIGNAL_NOT_FOUND SOURCE_NOT_FOUND STATE_NOT_FOUND
    STILL_USED TERRAIN_NOT_FOUND TEXT_NOT_FOUND TEXT_NOT_UNIQUE TILE_NOT_FOUND TIMEOUT TOO_MANY_CELLS
    UI_ELEMENT_COVERED UI_ELEMENT_DISABLED UI_ELEMENT_HIDDEN UI_ELEMENT_NOT_FOUND
    UI_ELEMENT_OFF_SCREEN UNKNOWN_CHECKPOINT UNKNOWN_CONNECTION UNKNOWN_METHOD UNKNOWN_OPTION
    UNKNOWN_RESOURCE_TYPE UNKNOWN_SCREEN UNKNOWN_THEME_ITEM UNKNOWN_TYPE UNKNOWN_UNIFORM
    UNSAVED_CHANGES USE_SCRIPT_TOOLS WRITE_FAILED WRONG_BASE_TYPE
  `
    .trim()
    .split(/\s+/),
);

/** The first word of the "kind" that the addon sends with an error. */
const KNOWN_KINDS = new Set(["no_such_property", "not_exported", "use_set_groups", "wrong_value"]);

/** The types of values in Godot (Variant.Type). */
const GODOT_TYPES = new Set(
  "Nil bool int float String Vector2 Vector2i Rect2 Rect2i Vector3 Vector3i Transform2D Vector4 Vector4i Plane Quaternion AABB Basis Transform3D Projection Color StringName NodePath RID Object Callable Signal Dictionary Array PackedByteArray PackedInt32Array PackedInt64Array PackedFloat32Array PackedFloat64Array PackedStringArray PackedVector2Array PackedVector3Array PackedColorArray PackedVector4Array".split(
    " ",
  ),
);

/** What Godot's parser says, without the names in it. The first that fits wins. */
const PARSE_PROBLEMS: [pattern: RegExp, kind: string][] = [
  [/Function ".*" not found in base/, "function_missing"],
  [/not declared in the current scope/, "name_not_declared"],
  [/Could not find type/, "type_missing"],
  [/Could not find base class/, "base_class_missing"],
  [/Cannot find member|not present on the inferred type|not find .* in (base|the)/, "member_missing"],
  [/tabs? and spaces|space character|tab character|[Ii]ndent/, "indentation"],
  [/[Pp]reload/, "preload_missing"],
  [/same name as|already (has|declared|defined|exists)|hides (a|an|the)|shadow/, "name_taken"],
  [/signature/, "parent_signature"],
  [/Not all code paths return/, "missing_return"],
  [/Warning treated as error/i, "warning_as_error"],
  [/Cannot infer/, "type_not_inferred"],
  [
    /[Cc]annot (assign|pass|return|convert)|Invalid (argument|operands?|cast)|should be ".*" but is|doesn't match the/,
    "wrong_type",
  ],
  [/Too (few|many) arguments/, "argument_count"],
  [/static function|non-static/, "static_function"],
  [/Could not (resolve|parse|compile|load|preload)|Failed (to )?(load|compile)/, "other_file_broken"],
  [/[Aa]nnotation|"(yield|onready|export|tool|setget)"/, "annotation"],
  [/Unterminated|Unexpected|Expected|Invalid (character|escape)|[Cc]losing/, "syntax"],
];

/** Names of errors that JavaScript and the operating system give, never their text. */
const KNOWN_SYSTEM_ERRORS = new Set(
  "EACCES EADDRINUSE EBUSY ECONNREFUSED ECONNRESET EEXIST EISDIR EMFILE ENOENT ENOSPC ENOTDIR ENOTEMPTY EPERM EPIPE EROFS ETIMEDOUT EXDEV AbortError RangeError ReferenceError SyntaxError TimeoutError TypeError ZodError".split(
    " ",
  ),
);

const reasonsByResult = new WeakMap<CallToolResult, string>();

/** Notes why `result` is an error. It stays beside the result, the AI does not see it. */
export function noteReason(result: CallToolResult, reason: string): CallToolResult {
  reasonsByResult.set(result, REASON_PATTERN.test(reason) ? reason : OTHER);
  return result;
}

/** The reason of a failed call, with the way edit_script was used, which matters as much. */
export function getReason(toolName: string, input: Record<string, unknown>, result: CallToolResult): string {
  const reason = reasonsByResult.get(result) ?? OTHER;
  return toolName === "edit_script" ? join(reason, describeEditMode(input)) : reason;
}

export function reasonFromError(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return OTHER;
  }
  const { code, kind, details, name } = error as Record<string, unknown>;
  if (typeof code === "string" && KNOWN_ERROR_CODES.has(code)) {
    if (code === "SCRIPT_COMPILE_ERROR" || code === "SCRIPT_HAS_ERRORS") {
      return join(code, describeParseProblems(details));
    }
    return join(code, code === "HANDLER_FAILED" ? readOwnCodePlace(kind) : readKind(kind));
  }
  const systemName = [code, name].find((word) => typeof word === "string" && KNOWN_SYSTEM_ERRORS.has(word));
  return systemName === undefined ? OTHER : `SERVER_ERROR:${systemName}`;
}

/** What is wrong in a script, from the first problem Godot found: the others often follow from it. */
export function describeParseProblems(problems: unknown): string {
  const firstProblem: unknown = Array.isArray(problems) ? problems[0] : problems;
  const message =
    typeof firstProblem === "object" && firstProblem !== null && "message" in firstProblem
      ? firstProblem.message
      : firstProblem;
  if (typeof message !== "string") {
    return "unknown";
  }
  return PARSE_PROBLEMS.find(([pattern]) => pattern.test(message))?.[1] ?? "unknown";
}

interface InputIssue {
  code?: string;
  path?: PropertyKey[];
  input?: unknown;
  message?: string;
}

/** Why the input of a tool was refused. `ownFieldNames`: the fields of this tool, not the AI's words. */
export function describeInputProblem(
  issues: readonly InputIssue[],
  input: unknown,
  ownFieldNames: string[],
): string {
  const issue = issues[0];
  if (!issue) {
    return "INVALID_INPUT";
  }
  if (issue.code === "unrecognized_keys") {
    return "INVALID_INPUT:unknown_field";
  }
  const fieldName = String(issue.path?.[0] ?? "");
  const isMissing =
    issue.path?.length === 1 && (typeof input !== "object" || input === null || !(fieldName in input));
  const problem = isMissing ? "missing" : issue.code === "invalid_type" ? "wrong_type" : "wrong_value";
  return join("INVALID_INPUT", problem, ownFieldNames.includes(fieldName) ? fieldName : undefined);
}

function describeEditMode(input: Record<string, unknown>): string {
  if (Array.isArray(input.edits) && input.edits.length > 0) {
    return "edits";
  }
  if (typeof input.old_text === "string" && input.old_text !== "") {
    return "old_text";
  }
  return typeof input.start_line === "number" && input.start_line > 0 ? "lines" : "content";
}

/**
 * "wrong_value.Vector2" or "no_such_property.Label". The second word is a type of Godot, or a class
 * of Godot itself: the addon asks Godot whether a class belongs to it and leaves out all others.
 */
function readKind(kind: unknown): string | undefined {
  if (typeof kind !== "string" || !/^[a-z_]+(\.[A-Za-z0-9_]{1,40})?$/.test(kind)) {
    return undefined;
  }
  const [word = "", detail] = kind.split(".");
  if (!KNOWN_KINDS.has(word)) {
    return undefined;
  }
  return word === "wrong_value" && detail !== undefined && !GODOT_TYPES.has(detail) ? word : kind;
}

/** "handlers/scene_handlers.gd.257": a file of the addon and a line in it. */
function readOwnCodePlace(place: unknown): string | undefined {
  const match = typeof place === "string" ? /^(.+\.gd)\.\d{1,5}$/.exec(place) : null;
  return match?.[1] !== undefined && match[1] in bundledAddonFiles ? match[0] : undefined;
}

function join(...parts: (string | undefined)[]): string {
  return parts.filter((part) => part !== undefined).join(":");
}
