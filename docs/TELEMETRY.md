# Anonymous usage counts

Godot Wingman can count how the MCP is used, so we can see what works on which computers
and AI apps and what does not. **It is off until you say yes.** The addon asks once, with a
window, about 10 minutes after an AI app first connects. Closing the window counts as "No".
Nothing is counted before you say yes.

## What is sent

One small message about every 10 minutes while the MCP server runs, and one when it stops:

| Field | Example |
|---|---|
| Godot Wingman version | `0.6.3` |
| Operating system and CPU | `win32`, `x64` |
| Godot version | `4.7.2` |
| AI app that connected | `codex`, `claude-code`, `hermes-agent` |
| How many tools the AI could see | `42` |
| For each tool: how often it was called, how often it failed and how often you did not allow it | `add_node: 12 calls, 1 error, 2 refused` |
| Why calls failed, as a fixed code and how often (since 0.6.3, has its own switch) | `edit_script: TEXT_NOT_FOUND 2` |
| A random install id | `e1c0...` (made on the first send, not derived from anything on your computer) |

The install id lets us count how many different computers use it. Delete `telemetry.json`
(see below) and you get a new one.

## Why calls failed

An error message holds names of nodes, files and variables, so no part of a message is sent.
Godot Wingman puts the reason together only from words in its own code:

- a code from a fixed list: `NODE_NOT_FOUND`, `TEXT_NOT_FOUND`, `INVALID_PROPERTY`;
- for a script Godot cannot read, the kind of mistake: `function_missing`, `indentation`, `syntax`;
- the class or type of Godot itself: `no_such_property.Label`, `wrong_value.Vector2`. Classes of your
  project and of extensions are left out;
- a field of the tool: `INVALID_INPUT:missing:node_path`;
- a place in Godot Wingman's own code when it broke down: `HANDLER_FAILED:handlers/scene_handlers.gd.257`.

Anything else becomes `OTHER`. The whole list is in
[`error-reasons.ts`](../server/src/telemetry/error-reasons.ts). A yes from before 0.6.3 did not
cover this, so the addon asks once more; "No" keeps the counts as they were.

## What is never sent

- Project names, folder or file paths, scene or script content, game data.
- What you or the AI typed, tool inputs and results, the text of errors, screenshots.
- Your name, e-mail address, or any account.
- Your IP address. Our code does not read it or store it. Cloudflare, which hosts the
  receiver, sees it while the request travels, like any website you visit.

Tool names are only counted when they are one of Godot Wingman's own tools.

## Where it goes

A small Cloudflare Worker at `wingman-stats.albis.dev`. Its code is in
[`telemetry-worker/`](../telemetry-worker). It checks every field, throws away anything
unexpected, and stores the counts in Cloudflare Workers Analytics Engine, which keeps data
for three months.

## Turn it on or off

- In Godot: the gear icon of the Wingman tab, "Share anonymous usage counts" and "Also share why tools failed".
- In a terminal: `godot-wingman telemetry on` (the counts and why calls failed), `godot-wingman telemetry off`, `godot-wingman telemetry` (shows the state).
- Environment variable `GODOT_WINGMAN_NO_TELEMETRY=1` or `DO_NOT_TRACK=1` switches it off whatever you answered.

Your answer is stored in `telemetry.json` in the Godot Wingman data folder
(`%APPDATA%\godot-wingman` on Windows, `~/Library/Application Support/godot-wingman` on macOS,
`~/.local/share/godot-wingman` on Linux).
