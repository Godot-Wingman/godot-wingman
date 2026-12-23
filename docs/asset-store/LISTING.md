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
| Tags | AI, LLM, MCP, ChatGPT, Tool, Claude, Editor, Harness, Gemini |
| Donation link | none |

**Summary and Description:** see `STORE-TEXT.md` (paste-ready). The pictures in the description
live in `docs/asset-store/description/` and load from GitHub; they are rendered from
`source/description.html` (open it with `#hero`, `#chat`, `#changes` or `#review`; `how.png` is a crop of the
website's "How it works" section).

**Tags:** AI, LLM, MCP, ChatGPT, Tool, Claude, Editor, Harness, Gemini (chosen by the author in the store form)

**AI usage disclosure** (mandatory; the store field holds at most 256 characters, this text is 255; check that it is still true before submitting):

Built with AI assistance: code, tests and docs were written with Claude Code under the author's direction. Screenshots are real captures of the editor and of the author's own game; the village scene in the editor was built with AI from that game's models.

## Media

The store wants 16:9 images, at least 1280x720 (1920x1080 .webp is best), at most 600 KB each: convert the PNG files to .webp before uploading.

- Thumbnail (1920x1080): `docs/asset-store/thumbnail.webp` (the store prefers .webp, max 600 KB; `thumbnail.png` is the same image), made from `docs/asset-store/source/thumbnail.html` and a real capture of the editor.
- Screenshots: `docs/images/editor.png` (My apps tab), `docs/asset-store/changes.png` (Checkpoints tab), `docs/asset-store/wingman-ai.png` (Wingman AI tab), `docs/asset-store/game-talk.webp`, `docs/asset-store/game-forest.webp`

## Versions

For each release: the version number (for example 0.4.6), the zip from that release, minimum Godot version **4.5**, and the release's changelog section from `CHANGELOG.md`.
