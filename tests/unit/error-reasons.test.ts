/** Why calls failed is told in fixed words only: nothing from a person's project can be in them. */
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { EditorRequestError } from "../../server/src/godot/editor-connection.ts";
import { errorToResult } from "../../server/src/mcp/tool-definition.ts";
import {
  describeInputProblem,
  describeParseProblems,
  getReason,
  KNOWN_ERROR_CODES,
  REASON_PATTERN,
  reasonFromError,
} from "../../server/src/telemetry/error-reasons.ts";

const repositoryFolder = join(import.meta.dir, "..", "..");

describe("error reasons", () => {
  test("every error code in the addon and the server is known", async () => {
    const unknownCodes = new Set<string>();
    for (const folder of ["addon/addons/godot_wingman", "server/src"]) {
      const base = join(repositoryFolder, folder);
      for await (const path of new Bun.Glob("**/*.{gd,ts}").scan(base)) {
        if (path.includes("generated")) continue;
        const text = await Bun.file(join(base, path)).text();
        for (const match of text.matchAll(/(?:Error\.new|EditorRequestError|\bnew)\(\s*"([A-Z][A-Z_]+)"/g)) {
          if (!KNOWN_ERROR_CODES.has(match[1] ?? "")) unknownCodes.add(match[1] ?? "");
        }
      }
    }
    expect([...unknownCodes]).toEqual([]);
    expect(KNOWN_ERROR_CODES.size).toBeGreaterThan(150);
  });

  test("a code of ours is the reason, the message never", () => {
    const error = new EditorRequestError("NODE_NOT_FOUND", "No node 'MySecretBoss' in res://secret.tscn");
    expect(reasonFromError(error)).toBe("NODE_NOT_FOUND");
    expect(reasonFromError(new EditorRequestError("MY_SECRET_CODE", "x"))).toBe("OTHER");
    expect(reasonFromError(new Error("C:/Users/Somebody/secret"))).toBe("OTHER");
    expect(reasonFromError("C:/Users/Somebody/secret")).toBe("OTHER");
    expect(reasonFromError(null)).toBe("OTHER");
  });

  test("errors of the computer are told by their name", () => {
    const busy = Object.assign(new Error("EBUSY: C:/Users/Somebody/a.json"), { code: "EBUSY" });
    expect(reasonFromError(busy)).toBe("SERVER_ERROR:EBUSY");
    expect(reasonFromError(new TypeError("undefined is not a function"))).toBe("SERVER_ERROR:TypeError");
  });

  test("the finer kind is checked", () => {
    const withKind = (code: string, kind: string) =>
      reasonFromError(new EditorRequestError(code, "", undefined, undefined, kind));
    expect(withKind("INVALID_PROPERTY", "no_such_property.Label")).toBe(
      "INVALID_PROPERTY:no_such_property.Label",
    );
    expect(withKind("INVALID_PROPERTY", "my_secret.Boss")).toBe("INVALID_PROPERTY");
    expect(withKind("INVALID_PROPERTY", "wrong_value.res://secret")).toBe("INVALID_PROPERTY");
    expect(withKind("HANDLER_FAILED", "handlers/scene_handlers.gd.257")).toBe(
      "HANDLER_FAILED:handlers/scene_handlers.gd.257",
    );
    expect(withKind("INVALID_PROPERTY", "wrong_value.Vector2")).toBe("INVALID_PROPERTY:wrong_value.Vector2");
    expect(withKind("INVALID_PROPERTY", "wrong_value.SecretProject")).toBe("INVALID_PROPERTY:wrong_value");
    expect(withKind("HANDLER_FAILED", "handlers/private_customer.gd.42")).toBe("HANDLER_FAILED");
    expect(withKind("HANDLER_FAILED", "C:/Users/Somebody/x.gd.1")).toBe("HANDLER_FAILED");
  });

  test("what is wrong in a script, without the names in it", () => {
    const messages: [string, string][] = [
      ['Parse Error: Function "attack_boss()" not found in base self.', "function_missing"],
      ['Parse Error: Identifier "secret" not declared in the current scope.', "name_not_declared"],
      ['Parse Error: Could not find type "SecretBoss" in the current scope.', "type_missing"],
      ["Parse Error: Mixed use of tabs and spaces for indentation.", "indentation"],
      ['Parse Error: Expected indented block after "if" block.', "indentation"],
      ['Parse Error: Unexpected "Indent" in class body.', "indentation"],
      ['Parse Error: Cannot assign a value of type "String" as "int".', "wrong_type"],
      ['Parse Error: Expected ")" after call arguments.', "syntax"],
      ['Parse Error: Preload file "res://secret.png" does not exist.', "preload_missing"],
      ["Something new about res://secret.gd", "unknown"],
    ];
    for (const [message, kind] of messages) {
      expect(describeParseProblems([{ message }])).toBe(kind);
    }
    expect(describeParseProblems(undefined)).toBe("unknown");
  });

  test("edit_script also says which way it was used", () => {
    const result = errorToResult(new EditorRequestError("TEXT_NOT_FOUND", "secret"));
    expect(getReason("edit_script", { old_text: "secret" }, result)).toBe("TEXT_NOT_FOUND:old_text");
    expect(getReason("edit_script", { edits: [{}], old_text: "" }, result)).toBe("TEXT_NOT_FOUND:edits");
    expect(getReason("edit_script", { start_line: 3 }, result)).toBe("TEXT_NOT_FOUND:lines");
    expect(getReason("read_script", {}, result)).toBe("TEXT_NOT_FOUND");
  });

  test("a refused input names only fields of the tool itself", () => {
    const fields = ["node_path", "properties"];
    expect(describeInputProblem([{ code: "invalid_type", path: ["node_path"] }], {}, fields)).toBe(
      "INVALID_INPUT:missing:node_path",
    );
    expect(
      describeInputProblem([{ code: "invalid_type", path: ["node_path"] }], { node_path: 1 }, fields),
    ).toBe("INVALID_INPUT:wrong_type:node_path");
    expect(describeInputProblem([{ code: "unrecognized_keys", path: [] }], { secret: 1 }, fields)).toBe(
      "INVALID_INPUT:unknown_field",
    );
    expect(describeInputProblem([{ code: "custom", path: ["secret"] }], { secret: 1 }, fields)).toBe(
      "INVALID_INPUT:wrong_value",
    );
  });

  test("the receiver uses the same pattern", async () => {
    const worker = await Bun.file(join(repositoryFolder, "telemetry-worker", "src", "index.ts")).text();
    expect(worker).toContain(`const REASON_PATTERN = ${REASON_PATTERN};`);
  });
});
