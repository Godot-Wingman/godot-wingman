import { describe, expect, test } from "bun:test";
import { BRIDGE_PROTOCOL_VERSION, LEGACY_BRIDGE_PROTOCOL } from "../../server/src/product.ts";
import { describeAddonCompatibility } from "../../server/src/tools/core/setup-tools.ts";

describe("bridge protocol", () => {
  test("the server and the addon name the same protocol number", async () => {
    const pluginScript = await Bun.file(
      new URL("../../addon/addons/godot_wingman/plugin.gd", import.meta.url),
    ).text();
    const addonProtocol = /^const BRIDGE_PROTOCOL_VERSION := (\d+)/m.exec(pluginScript)?.[1];
    expect(Number(addonProtocol)).toBe(BRIDGE_PROTOCOL_VERSION);
  });

  test("an addon without a protocol is the legacy profile", () => {
    expect(LEGACY_BRIDGE_PROTOCOL).toBeLessThan(BRIDGE_PROTOCOL_VERSION);
  });

  test("an older addon is called outdated, a newer one is not", () => {
    expect(describeAddonCompatibility("0.4.7", LEGACY_BRIDGE_PROTOCOL, "0.5.0")).toContain("outdated");
    expect(describeAddonCompatibility("0.5.0", BRIDGE_PROTOCOL_VERSION, "0.5.0")).toBe("");
    expect(describeAddonCompatibility("0.5.3", BRIDGE_PROTOCOL_VERSION, "0.5.0")).toBe("");
  });

  test("an addon with a newer protocol asks for a Godot Wingman update", () => {
    expect(describeAddonCompatibility("0.9.0", BRIDGE_PROTOCOL_VERSION + 1, "0.5.0")).toContain(
      "needs a newer Godot Wingman",
    );
  });
});
