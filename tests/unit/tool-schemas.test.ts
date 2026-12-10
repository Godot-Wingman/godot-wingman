/**
 * Tests that no tool input schema uses anyOf or oneOf. Some AI apps and models cannot handle
 * them, so every tool takes one simple type per field.
 */
import { expect, test } from "bun:test";
import { z } from "zod";
import { ALL_TOOLSETS } from "../../server/src/tools/toolsets.ts";

test("no tool input schema contains anyOf or oneOf", () => {
  const offenders: string[] = [];
  for (const toolset of ALL_TOOLSETS) {
    for (const tool of toolset.tools) {
      const schemaText = JSON.stringify(z.toJSONSchema(z.object(tool.inputShape)));
      if (schemaText.includes('"anyOf"') || schemaText.includes('"oneOf"')) {
        offenders.push(tool.name);
      }
    }
  }
  expect(offenders).toEqual([]);
});
