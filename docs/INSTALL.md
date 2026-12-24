# Installing Godot Wingman

Godot Wingman comes in two forms: a small file (`godot-wingman.js`, about 1-2 MB) that runs with [Bun](https://bun.sh), or a single executable file with Bun built in (about 100 MB). Your AI client starts it in the background and talks to it; you never run it by hand.

## Install with one command (recommended)

**Windows** (PowerShell):

```powershell
irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
```

**macOS and Linux** (Terminal):

```sh
curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
```

The script uses Bun when it is installed (version 1.3 or newer) and installs it with Bun's own installer when it is missing; then it downloads the small `godot-wingman.js`. If Bun cannot be used, it downloads the single executable instead. To always use the executable and never install Bun, set `GODOT_WINGMAN_USE_EXECUTABLE=1` first. It checks the download's SHA-256 checksum, installs it (Windows: `%LOCALAPPDATA%\Programs\godot-wingman`, added to your PATH; macOS and Linux: `~/.local/bin`) and runs `godot-wingman setup`. That adds Godot Wingman to the AI apps it finds: Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build and Hermes Agent. A copy of every settings file it changes is kept next to it (`.before-godot-wingman`). Restart those apps afterwards.

Files downloaded by these scripts are not marked as coming from the internet, so Windows SmartScreen and macOS Gatekeeper do not warn about them. Read the scripts first if you like: [install.ps1](../install/install.ps1), [install.sh](../install/install.sh).

Then ask your AI: *"Create a new Godot game in C:/games/my-game"* or *"Open my Godot project in D:/games/platformer"*.

## Install by hand

### 1. Download

Get the file for your system from [Releases](https://github.com/Godot-Wingman/godot-wingman/releases):

| System | File |
|---|---|
| Windows | `godot-wingman-windows-x64.exe` |
| macOS (Apple Silicon) | `godot-wingman-macos-arm64` |
| macOS (Intel) | `godot-wingman-macos-x64` |
| Linux | `godot-wingman-linux-x64` or `godot-wingman-linux-arm64` |
| Any system with Bun 1.3+ | `godot-wingman.js` (run it with `bun /path/to/godot-wingman.js`; in AI client settings use Bun as the command and the file as the first argument) |

Put it somewhere permanent, for example `C:\Tools\godot-wingman.exe` or `~/bin/godot-wingman`.

- **Windows:** the file is not signed yet, so Windows may say it is an unknown app. Run `Unblock-File C:\Tools\godot-wingman.exe` once in PowerShell, or choose More info → Run anyway.
- **macOS:** the file is not signed yet. Allow it once with `xattr -d com.apple.quarantine ~/bin/godot-wingman` and `chmod +x ~/bin/godot-wingman`.
- **Linux:** make it executable with `chmod +x ~/bin/godot-wingman`.

Check it works: `godot-wingman doctor` lists the Godot versions it found.

### 2. Add it to your AI client

`godot-wingman setup` does this for every AI app it finds. You can also do it one app at a time:

- In Godot, open the **Godot Wingman** panel (a tab next to the Inspector on the right), click **Connect AI apps** on its **My apps** tab (also behind the gear). It lists the AI apps, shows which ones are connected, has a **Connect** button for apps that are installed but not set up yet, and a download link for the others. For VS Code it writes `.vscode/mcp.json` in the open project.
- In a terminal: `godot-wingman setup --status` shows the state of every app without changing anything, and `godot-wingman setup --client cursor` sets up one app (`codex`, `claude-desktop`, `cursor`, `windsurf`, `antigravity`, `kimi-code`, `qwen-code`, `grok-build`, `hermes`, `claude-code`, or `vscode` with `--project <Godot project folder>`).

To do it by hand:

In the examples, replace `/path/to/godot-wingman` with the real path. On Windows, write paths in JSON with double backslashes (`C:\\Tools\\godot-wingman.exe`) or forward slashes (`C:/Tools/godot-wingman.exe`).

#### Claude Code

```
claude mcp add godot-wingman -- /path/to/godot-wingman
```

Add `--scope user` to use it in every project.

#### Claude Desktop

Settings → Developer → Edit Config, then add to `claude_desktop_config.json` (the packaged Windows version reads it from `%LOCALAPPDATA%\Packages\Claude_<id>\LocalCache\Roaming\Claude`, even though Edit Config opens the one in `%APPDATA%\Claude`):

```json
{
  "mcpServers": {
    "godot-wingman": { "command": "/path/to/godot-wingman" }
  }
}
```

Restart Claude Desktop.

#### Cursor

`.cursor/mcp.json` in your project (or `~/.cursor/mcp.json` for all projects):

```json
{
  "mcpServers": {
    "godot-wingman": { "command": "/path/to/godot-wingman" }
  }
}
```

#### VS Code (GitHub Copilot)

`.vscode/mcp.json` in your project:

```json
{
  "servers": {
    "godot-wingman": { "type": "stdio", "command": "/path/to/godot-wingman" }
  }
}
```

#### OpenAI Codex CLI

`~/.codex/config.toml`:

```toml
[mcp_servers.godot-wingman]
command = "/path/to/godot-wingman"
# Opening a project can take longer than Codex's default of 60 seconds per tool call.
tool_timeout_sec = 300
```

#### Windsurf

`~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "godot-wingman": { "command": "/path/to/godot-wingman" }
  }
}
```

#### Antigravity

`~/.gemini/config/mcp_config.json` ([source](https://antigravity.google/docs/mcp)):

```json
{
  "mcpServers": {
    "godot-wingman": { "command": "/path/to/godot-wingman" }
  }
}
```

#### Kimi Code

`~/.kimi-code/mcp.json`, or `$KIMI_CODE_HOME/mcp.json` when that variable is set ([source](https://www.kimi.com/code/docs/en/kimi-code-cli/customization/mcp)):

```json
{
  "mcpServers": {
    "godot-wingman": { "command": "/path/to/godot-wingman" }
  }
}
```

#### Qwen Code

`~/.qwen/settings.json` (user scope, the default; [source](https://qwenlm.github.io/qwen-code-docs/en/users/features/mcp/)). Keep the other settings in the file and add:

```json
{
  "mcpServers": {
    "godot-wingman": { "command": "/path/to/godot-wingman" }
  }
}
```

#### Grok Build (xAI)

`~/.grok/config.toml` (user scope; [source](https://docs.grok.com/build/features/mcp-servers)). Or run `grok mcp add godot-wingman -- /path/to/godot-wingman`. The section is the same as Codex's:

```toml
[mcp_servers.godot-wingman]
command = "/path/to/godot-wingman"
```

#### Hermes Agent

`~/.hermes/config.yaml`; on native Windows `%LOCALAPPDATA%\hermes\config.yaml`; `$HERMES_HOME/config.yaml` when that variable is set ([source](https://hermesagent.com/docs/reference/mcp-config-reference)). Keep the other settings and add under `mcp_servers`:

```yaml
mcp_servers:
  godot-wingman:
    command: "/path/to/godot-wingman"
```

Then run `/reload-mcp` in a Hermes chat, or start Hermes again.

#### OpenCode, Cline, Roo Code and Kilo Code

`godot-wingman setup` does not set these up yet: their settings files are in different places and formats depending on the version, and we only add an app automatically after checking its documentation. Add Godot Wingman with the app's own MCP settings, using the command `/path/to/godot-wingman` with no arguments:

- **OpenCode:** [MCP servers](https://opencode.ai/docs/mcp-servers). Its `opencode mcp add` command differs between versions, so read `opencode mcp add --help` first.
- **Cline:** the **Configure MCP Servers** button opens the settings file. A local server is an entry under `mcpServers` with `command` and `args` ([source](https://docs.cline.bot/mcp/mcp-overview)).
- **Roo Code:** the **Edit Global MCP** button opens `mcp_settings.json`. The format is the same `mcpServers` entry ([source](https://roocodeinc.github.io/Roo-Code/features/mcp/using-mcp-in-roo)).
- **Kilo Code:** uses a top-level `mcp` key, with `"type": "local"` and `"command"` as one array ([source](https://kilo.ai/docs/automate/mcp/using-in-kilo-code)).

#### Any other MCP client

Godot Wingman is a standard MCP server over stdio. Configure the command `/path/to/godot-wingman` with no arguments.

## Use it

Ask your AI something like: *"Open my Godot project in D:/games/platformer and tell me what is in the main scene."* For a new game: *"Create a new 2D Godot game in C:/games/space-shooter."* (the AI calls `create_project`).

The AI calls `launch_editor`, which installs the addon into `res://addons/godot_wingman`, enables it and opens the editor. You can also install the addon yourself: `godot-wingman install /path/to/project`.

## Options

Add options as arguments (`"args": [...]` in JSON configs, after `--` for Claude Code):

| Option | Meaning |
|---|---|
| `--mode full` | Default. The AI may use every enabled tool. Editor changes can be undone with Ctrl+Z. |
| `--mode confirm` | Before every change, Godot shows a dialog with everything the AI wants to do (GDScript code in full). Choose Allow, Allow this tool for the session, or Deny. |
| `--mode read-only` | Tools that change anything are hidden. The AI can only look. |
| `--toolsets edit` | Toolsets enabled at start: a profile (`minimal`, `default`, `edit`, `2d`, `3d`, `play`, `all`) or names like `core,scene,animation`. The AI can still switch toolsets later. |
| `--images off` | For AIs whose model cannot see pictures: screenshots and pictures attached in the chat are not sent. The tool answers with a short text that points to the text tools (`get_scene_tree`, `get_game_tree`...). Also `GODOT_WINGMAN_IMAGES=off`. Default: `on`. You can also turn pictures off for one AI with the **Images** checkbox on its card in the panel. |
| `--project /path` | Which editor to use when several projects are open. |
| `--no-update-check` | Do not look for new versions on GitHub (see Updating). |

Example for Claude Desktop with confirmation and the playtesting tools:

```json
{
  "mcpServers": {
    "godot-wingman": { "command": "/path/to/godot-wingman", "args": ["--mode", "confirm", "--toolsets", "play"] }
  }
}
```

The same options can be set with the environment variables `GODOT_WINGMAN_MODE`, `GODOT_WINGMAN_TOOLSETS`, `GODOT_WINGMAN_PROJECT` and `GODOT_WINGMAN_NO_UPDATE_CHECK=1`.

The permission mode can also be chosen in Godot, for each connected AI: open the **Godot Wingman** panel (a tab next to the Inspector) and choose it in the message box on the **My apps** tab (pick the app at the top first) or behind the gear, under **AI apps**. Each AI app keeps its mode for the project on your computer; apps that connect for the first time get the mode set there under **New apps start with**. If it differs from `--mode`, the stricter of the two applies.

## Updating

At most once a day, Godot Wingman downloads the list of its releases from GitHub (nothing is sent with the request). When a newer version exists, the AI tells you and, if you agree, installs it with the `update_godot_wingman` tool. You can also update yourself:

```
godot-wingman update
```

The download is checked against the release's SHA-256 checksums before it replaces the old file. The new version runs after you restart your AI app; your AI then also updates the addon in your project. If Godot is open with the older addon, the AI hears about it when it connects, and `install_addon` saves your open scenes and scripts, updates the addon and restarts Godot. It does not do that while your game runs or while a new scene was never saved.

## Several AIs in one editor

More than one AI app can work in the same editor at once. The Godot Wingman panel shows which AI made each change. The AIs hear about each other when they connect and can tell each other what they are about to change (`tell_other_ais`).

## Wingman AI, the AI built into the panel

No AI app is needed for the **Wingman AI** tab. It runs on [OpenCode](https://opencode.ai) (open source). Press **Start**: if OpenCode is not on your computer yet, the button says **Download and start** with the size, fetches version 1.19.6 from OpenCode's GitHub releases into Godot Wingman's data folder and checks it against a fixed checksum before it runs. It needs the Godot Wingman program, version 0.5.0 or newer.

It starts with a free model that needs no account. Click its name at the top of the tab for the other choices; your own API key (OpenRouter, Anthropic, OpenAI or Google) goes in under the gear and is stored in Godot Wingman's data folder, never in your project. What happens to your messages depends on the model and its provider: the panel links to where that is written.

## Talking to the AIs in Godot

The **My apps** tab of the Godot Wingman panel lets you write to every AI or to one of them (click the name at the top to pick another), attach project files, folders, selected nodes, a screenshot of the editor or files from your computer (also by dragging them from the FileSystem and Scene docks), and read their answers with formatting and code blocks. Under each of your messages you see whether the AI has read it, and when. In the chat with **Everyone**, each message also shows who wrote it to whom.

An MCP server cannot wake up an AI that is waiting for you in its own app. So Godot Wingman tells every AI to keep listening after it finishes a task: it calls `wait_for_person_message` again and again (each call waits 45 seconds, then says there is no message yet) and answers in the panel with `reply_to_person`. Its settings card says **Listening** while it waits. An AI that does not follow this reads your message the next time it uses Godot; ask it once in its own app, for example "Listen to me in the Godot Wingman chat." An AI that listens keeps working in its own app, so it uses its tokens while it waits. Tell it to stop listening, or write to it in its own app, when you are done.

If you pay per use with an API key, tell Godot Wingman with `godot-wingman billing api`: AIs then listen only when you ask them to, and stop by themselves after about 15 minutes without a message. `godot-wingman billing subscription` switches back. The change applies the next time your AI app starts the server.

The chat is kept in the project's `.godot/godot_wingman/chat.json`. Godot does not export the `.godot` folder's own files, so the chat never ends up in your game. The panel shows the newest 200 messages; older ones are moved to `chat-history.jsonl` in the same folder and are never deleted by the addon.

When you press Ctrl+Z, change something by hand, or go back to an earlier step in the panel, every connected AI is told with its next tool result.

## Checkpoints

A checkpoint is a saved state of your project, like the saves of a game.

- **By itself:** every 10 minutes while something changes, and before a change by an AI when the last one is older than that. The newest 10 are kept.
- **Before the game runs:** one is saved every time you or an AI start the game, if something changed since the last one. The newest 10 of these are kept as well.
- **With a name:** type one in the **Checkpoints** tab of the panel and press **Save**, or ask your AI, for example "save a checkpoint, the boss fight works". These stay until you delete them.
- **Going back:** click a checkpoint in the **Checkpoints** tab, then **Go back here**. You can also rename or delete it there. Or ask your AI to go back to one. Godot shows which files change and asks you first, also with full access. The state before is saved as a checkpoint too, so you can return to it.
- **Comparing:** click a checkpoint, then **Compare**, and choose the project now or another checkpoint. You see every file that is different, with its old and new code.

The **Checkpoints** tab also lists what the AIs changed, between the checkpoints. Every day is a folder; click a change for the old and the new code. The list goes back 30 days.

A checkpoint has the text files of your project up to 2 MB each: scripts, scenes, resources, settings and import options. Changes in open scenes are included even if you did not save them. Images, sounds, models, binary scenes and resources (`.scn`, `.res`), and unsaved text in the Script editor are not included. It does not replace version control such as Git.

They are kept in the `.wingman` folder of your project. Git ignores that folder, and it never ends up in your game. You can delete it when Godot is closed; the checkpoints and the list of changes are then gone.

## Godot not found?

Godot Wingman looks for Godot in the usual places (PATH, Desktop, Downloads, `~/Godot`, Program Files, Steam, /Applications...). If yours is elsewhere, set the environment variable `GODOT_PATH` to the executable, or tell the AI the path; it passes it to `launch_editor`, and the path is remembered.

## Running from source

```
git clone --recurse-submodules https://github.com/Godot-Wingman/godot-wingman
cd godot-wingman
bun install
bun run bundle-addon
```

Then use `bun` as the command and `["run", "/path/to/godot-wingman/server/src/main.ts"]` as the arguments.

## Uninstalling

Delete the executable and remove it from your AI client. In a project, delete `res://addons/godot_wingman` and turn the plugin off in Project Settings → Plugins. Delete the `.wingman` folder too if you do not need its checkpoints. Godot Wingman's own files (editor registry, documentation cache) live in `%APPDATA%\godot-wingman` (Windows), `~/Library/Application Support/godot-wingman` (macOS) or `~/.local/share/godot-wingman` (Linux).
