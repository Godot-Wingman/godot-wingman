# Godot Wingman and other Godot MCP servers

There are several MCP servers for Godot. They make different choices, and the right one depends on what you need. This page lists facts, each taken from the project's own README or repository page on **2026-12-18**. Projects change quickly, so check the linked page before you decide. If something here is out of date or wrong, please [open an issue](https://github.com/Godot-Wingman/godot-wingman/issues) and we will fix it.

Tool counts are not directly comparable: some projects count every action as a tool, others group many actions into one tool and count the actions separately. We copy each project's own wording.

| Project | License | Godot version | What you need to run it | Tools (as the README states) | Usage data |
|---|---|---|---|---|---|
| **Godot Wingman** (this project) | AGPL-3.0 | 4.5 and newer, tested with 4.5.2, 4.6.3, 4.7.2 and 4.8 | The install script sets everything up (it uses Bun, or a single standalone program). No Node, Python or uv | 130 tools in 20 toolsets, most switched on only when needed ([list](TOOLS.md)) | Anonymous counts and kinds of errors, sent only if you say yes; [exactly what](TELEMETRY.md) |
| [hi-godot/godot-ai](https://github.com/hi-godot/godot-ai) | MIT | 4.7 or later | uv (runs a Python server) | See its tools page | Collected unless you turn it off |
| [NPGameDev/godot-mcp-toolkit](https://github.com/NPGameDev/godot-mcp-toolkit) | MIT | 4.2 and newer | Node.js 22 or newer | 150+ operations; the starting tool list costs about 8,800 tokens | None (it checks GitHub once a day for updates) |
| [satelliteoflove/godot-mcp](https://github.com/satelliteoflove/godot-mcp) | MIT | 4.5 and newer | Node.js 20 or newer | 21 tools, 86 actions | Not stated |
| [hybridindie/godot-mcp](https://github.com/hybridindie/godot-mcp) | MIT | 4.4 to 4.8 | Python 3.11 or newer and uv | 208 tools in 29 categories, one category on at start | None |
| [jlivingston-Cipher/godot-breakpoint-mcp](https://github.com/jlivingston-Cipher/godot-breakpoint-mcp) | MIT | 4.2 and newer (4.4 recommended) | Node.js | 298 tools (285 on by default) | Not stated |
| [wgt19861219/godot-mcp-enhanced](https://github.com/wgt19861219/godot-mcp-enhanced) | MIT | Compatibility matrix for 4.5 to 4.7 | Node.js | 46 tools | Off unless you turn it on |
| [youichi-uda/godot-mcp-pro](https://github.com/youichi-uda/godot-mcp-pro) | Plugin MIT, server PolyForm Shield 1.0.0 | 4.4 and newer | Included in the download | Free edition: 63 tools. Paid full version ($15 once): 207 tools | None |
| [Coding-Solo/godot-mcp](https://github.com/Coding-Solo/godot-mcp) | MIT | Not stated | Node.js 18 or newer | Not counted (launch, run, debug output, scene editing) | Not stated |

## What Godot Wingman does differently

Only things you can check in this repository:

- **Permission modes for each connected AI.** `full`, `confirm` (you approve every change in Godot) and `read-only`. See [Permission modes](../README.md#permission-modes).
- **The AI is told when you change things yourself.** When you press Ctrl+Z or edit by hand, the next tool result says so.
- **Several AIs in one editor.** They can message each other, and you can write to all of them from the panel in Godot.
- **A built-in AI** (Wingman AI) that starts with a free model, for people who have no AI app yet.
- **A free, standalone install** with no Node, Python or uv to manage.

## What others do that Wingman does not

- Larger tool lists exist (for example 298 and 208 tools), and some projects ship a debugger with breakpoints. Wingman reads the running game's logs, errors with stack traces and performance numbers, but it has no breakpoint debugger.
- Wingman is new and has few users. The projects above with thousands of stars have far more testing in the real world.
- Wingman is under AGPL-3.0, which is stricter than MIT if you want to build a product on its code.

## Sources

Each row comes from the README and repository page of the project in the first column, read on 2026-12-18. Godot Wingman's own numbers come from this repository ([TOOLS.md](TOOLS.md), [CI](../.github/workflows/ci.yml)).
