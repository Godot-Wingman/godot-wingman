# Godot Asset Store listing

What to fill in at https://store.godotengine.org (log in, then **Upload Asset**). Rules:
https://docs.godotengine.org/en/stable/community/asset_store/submitting_to_asset_store.html

## Files

Upload `godot-wingman-addon.zip` from the newest GitHub release. The release workflow builds it
in the layout the store wants: `addons/godot_wingman/` at the root of the zip. The LICENSE with the
copyright line lives inside `addons/godot_wingman/`; the reviewers asked for none at the zip root.

## Settings

| Field | Value |
|---|---|
| Asset name | Godot Wingman |
| URL slug | godot-wingman |
| Asset type | Addon |
| License | AGPL-3.0 (the same as the repository) |
| Source code | https://github.com/Godot-Wingman/godot-wingman |
| Tags | ai, llm, mcp, claude, codex, editor |
| Donation link | none |

**Summary** (limit 500 characters, this text is 368):

Use the AI app you already have (Claude, Codex, Cursor, Windsurf, GitHub Copilot) inside your open Godot editor. It builds scenes, writes and checks scripts, plays your game with real key presses and fixes the bugs it finds, while you watch every change in a panel, chat with it and undo any step. Free, open source, no account, no telemetry, nothing extra to pay for.

**Tags:** ai, llm, mcp, claude, codex, editor (the store allows a few; add "llm", it is the tag the other AI add-ons use)

**Description** (limit 20,000 characters; Markdown headings are fine):

Godot Wingman connects the AI app you already use to your open Godot editor. Claude, Codex, Cursor, Windsurf and GitHub Copilot can then work in the editor the same way you do: you describe what you want in plain words, and the AI builds it in front of you.

Website: https://wingman.albis.dev  |  Source and issues: https://github.com/Godot-Wingman/godot-wingman  |  Discussions: https://github.com/Godot-Wingman/godot-wingman/discussions

## What the AI can do

- Build and change scenes: add nodes, set properties in the Inspector, connect signals, create resources.
- Write and edit GDScript and C# scripts. GDScript is checked by Godot's own parser before it is saved.
- Run the game and play it with real key presses and mouse clicks, take screenshots, read the errors and fix them.
- Work with animations, tilemaps (including terrain painting), UI, 3D, shaders and audio, and export the finished game.
- Look things up in the documentation of the Godot version you have installed, instead of guessing APIs that changed.

For example: "Add a double jump to the player", "Make a main menu with Play and Quit buttons", "Build a second level with more coins", or "The game crashes when I pick up a coin, find out why."

## Why Godot Wingman

- **Bring your own AI app.** There is no second subscription and no extra account. Whatever you already pay for or run locally (for example LM Studio) keeps working, now with the Godot editor in reach.
- **You stay in control.** Every change goes through the editor's undo history, so Ctrl+Z works as usual. The Godot Wingman panel lists everything the AI changed, and one button takes the project back to how it was before any step.
- **A permission level for each AI.** Choose per AI: everything, ask before each change (you see the full change and choose Allow or Deny), or only look.
- **It respects your hands.** When you undo something or edit by hand, the AI is told, so it does not overwrite your work.
- **Several AIs, one editor.** They can work at the same time and tell each other what they are changing.
- **Private by design.** Everything runs on your computer. No accounts, no telemetry. The add-on is an editor tool only and is never included in exported games, so what you make with it is yours, under any license.

## Talk to your AIs from Godot

- The Chat tab lets you write to one AI or to all of them without leaving the editor.
- Attach project files, folders, selected nodes or a screenshot of the editor, also by dragging them in from the FileSystem and Scene docks.
- Answers show up with formatting and code blocks you can copy, and you see when each AI has read your message.

## Getting started

1. Enable the plugin in Project Settings > Plugins.
2. Open the Godot Wingman panel at the bottom of the editor and click Connect AI apps.
3. If the small companion program is missing, the panel shows a one-line installer. Then click Connect next to your AI app and restart it.
4. Ask your AI to open your Godot project.

## Questions

**Does it cost anything?** No. Godot Wingman is free and open source (AGPL-3.0). Your AI app has its own price, which you already know.

**Does my project leave my computer?** Godot Wingman itself sends nothing anywhere. Your AI app sends what it needs to its model provider, as it always does; check that provider's policy.

**Is it like the AI chat add-ons that bring their own assistant?** Those ship one built-in assistant. Godot Wingman instead lets the AI app of your choice drive the editor, so you keep your model, your subscription and your habits.

**Which Godot versions?** Godot 4.5 and newer, with GDScript and C#.

Godot Wingman is a community project, not made by, affiliated with or endorsed by the Godot Foundation.

**AI usage disclosure** (mandatory; the store field holds at most 256 characters, this text is 234; check that it is still true before submitting):

Built with AI assistance: the code, tests and docs were written with Claude Code under the author's direction. The screenshots are real captures of the editor and of a demo game made through Godot Wingman, using Kenney's free CC0 art.

## Media

The store wants images of at least 1280x720.

- Thumbnail (1920x1080): `docs/asset-store/thumbnail.webp` (the store prefers .webp, max 600 KB; `thumbnail.png` is the same image), made from `docs/asset-store/source/thumbnail.html` and a real capture of the editor.
- Screenshots: `docs/images/editor.png` (Chat tab), `docs/asset-store/changes.png` (Changes tab), `docs/asset-store/connect-ai-apps.png` (the real dialog over the editor), `docs/images/game-coins.png`, `docs/images/game-double-jump.png`

## Versions

For each release: the version number (for example 0.4.6), the zip from that release, minimum Godot version **4.5**, and the release's changelog section from `CHANGELOG.md`.
