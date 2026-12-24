import { describe, expect, test } from "bun:test";
import {
  describeAddonCompatibility,
  describeOldAddonForNews,
  OldAddonStop,
} from "../../server/src/godot/addon-compatibility.ts";
import { BRIDGE_PROTOCOL_VERSION, LEGACY_BRIDGE_PROTOCOL } from "../../server/src/product.ts";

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

  test("the news about an old addon says what this AI can do about it", () => {
    const oldAddon = { addonVersion: "0.4.7", projectPath: "C:/games/space" };
    const normal = describeOldAddonForNews(oldAddon, "0.5.0", { canChange: true });
    expect(normal).toContain("version 0.4.7");
    expect(normal).toContain('install_addon with project_path "C:/games/space"');
    const readOnly = describeOldAddonForNews(oldAddon, "0.5.0", { canChange: false });
    expect(readOnly).not.toContain("install_addon");
    expect(readOnly).toContain("Tell the person");
    expect(
      describeOldAddonForNews({ ...oldAddon, addonVersion: "0.5.0" }, "0.5.0", { canChange: true }),
    ).toBe("");
  });

  test("trying the update in one project does not open another one, and nobody is blocked for good", async () => {
    let project = "first";
    const stop = new OldAddonStop(async () => ({ addonVersion: "0.4.7", projectPath: project }), "0.5.0");
    expect(await stop.findReasonToWait("add_node")).toContain("install_addon");
    expect(await stop.findReasonToWait("reply_to_person")).toBeNull();
    expect(await stop.findReasonToWait("install_addon")).toBeNull();
    expect(await stop.findReasonToWait("add_node")).toBeNull();
    project = "second";
    for (let attempt = 0; attempt < 3; attempt++) {
      expect(await stop.findReasonToWait("add_node")).not.toBeNull();
    }
    expect(await stop.findReasonToWait("add_node")).toBeNull();
  });

  test("an addon with a newer protocol asks for a Godot Wingman update", () => {
    expect(describeAddonCompatibility("0.9.0", BRIDGE_PROTOCOL_VERSION + 1, "0.5.0")).toContain(
      "needs a newer Godot Wingman",
    );
  });
});
