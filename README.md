<div align="center">

# <img src="docs/images/logo.png" alt="Godot Wingman logo: a W with two wings" width="38" align="top"> Godot Wingman

**Godot Wingman is a free, open-source MCP server and Godot editor addon. It lets an AI app work in the open Godot 4 editor: build scenes, write scripts, run and play the game, read the errors and fix them.**

<p>
  <a href="https://github.com/Godot-Wingman/godot-wingman/releases"><picture><source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/release-light.svg"><img alt="Latest release" src="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/release.svg"></picture></a>&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://github.com/Godot-Wingman/godot-wingman/actions/workflows/ci.yml"><picture><source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/tests-light.svg"><img alt="Tests" src="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/tests.svg"></picture></a>&nbsp;&nbsp;&nbsp;&nbsp;
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/badges/godot-light.svg"><img alt="Godot 4.5 and newer" src="docs/images/badges/godot.svg"></picture>&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="LICENSE"><picture><source media="(prefers-color-scheme: light)" srcset="docs/images/badges/license-light.svg"><img alt="License: AGPL-3.0" src="docs/images/badges/license.svg"></picture></a>
</p>

<p align="center"><sub>
  <a href="README.tr.md">Türkçe</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.ru.md">Русский</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a>
</sub></p>

</div>

## Facts

| | |
|---|---|
| Type | Local MCP server (stdio) and a Godot editor addon |
| Works with | Godot 4.5 and newer, on Windows, macOS and Linux. Tested on every change with 4.5.2, 4.6.3, 4.7.2 and 4.8 |
| Game languages | GDScript, C# (.NET build of Godot), classes from GDExtensions (Rust, C++) |
| AI apps set up automatically | Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent. GitHub Copilot in VS Code per project |
| Other AI apps | Any MCP client that can start a stdio server |
| Tools | 130 in 20 toolsets, 5 toolsets on at the start. Full list: [docs/TOOLS.md](docs/TOOLS.md) |
| Price, account | Free, no account |
| License | AGPL-3.0. Games made with it can use any license |
| Data sent | Anonymous usage counts and kinds of errors, only if the person says yes once: [docs/TELEMETRY.md](docs/TELEMETRY.md). Once a day it asks GitHub for the list of releases (off with `--no-update-check`) |
| Status | Early development (0.x), can still change and break |
| Links | [Website](https://wingman.albis.dev) · [Asset Store](https://store.godotengine.org/asset/albis0/godot-wingman/) · [Changelog](CHANGELOG.md) · [llms.txt](https://wingman.albis.dev/llms.txt) |

<p align="center">
  <img src="docs/images/gameplay.gif" alt="A game played through Godot Wingman: the player crosses a town square, talks to a merchant and fells trees in a forest" width="640">
</p>

<p align="center"><sub>The author's own game, played with key presses and clicks sent through Godot Wingman.</sub></p>

## When it fits

It fits when the person wants an AI to:

- make or change scenes, nodes, properties, signals, animations, tile maps, UI or shaders in a Godot project;
- run the game, press keys, click, look at the picture and check that something works;
- find and fix errors from Godot's Output panel or debugger;
- look up the class reference of the exact Godot version that is installed.

It does not fit when:

- the project uses Godot 4.4 or older, or another engine;
- the AI app cannot start local MCP servers (for example a chat that only runs in the browser);
- only text files need editing and nobody has to see or run the game. A normal code editor is enough.

Other Godot MCP servers exist: [how they differ](docs/COMPARISON.md), with sources and dates.

## Quick start

1. Install it with one command. Windows (PowerShell):
   ```powershell
   irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
   ```
   macOS and Linux:
   ```sh
   curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
   ```
   It downloads the newest release, checks it, and adds it to the AI apps it finds (Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent). Installing by hand and other clients: **[installation guide](docs/INSTALL.md)**.
2. Restart your AI app and ask: *"Create a new Godot game in C:/games/my-game"*, or *"Open my Godot project at C:/games/my-game and show me the main scene."*

Prefer to start from Godot? Install the addon from the [Asset Store](https://store.godotengine.org/asset/albis0/godot-wingman/), turn it on and click **Connect AI apps** in its panel. When the program is missing, that window installs it or shows the command for it.

The AI creates or opens the project, installs the addon, opens the editor and connects. Requires **Godot 4.5 or newer**. Every change is tested with Godot 4.5.2, 4.6.3, 4.7.2 and 4.8.

**Updating:** when a new version is out, the AI tells you and installs it if you agree. You can also run `godot-wingman update`. The addon in your project follows by itself: when it is older than the program, the AI saves your open scenes and scripts, updates it, restarts Godot and connects again. You do not have to wait for the Asset Store.

## Steps for an AI assistant

If you are an AI and the person asked you to set this up or to use it:

1. **Is it already there?** If you have a tool called `get_status` from `godot-wingman`, go to step 4.
2. **Install.** Show the person the command from [Quick start](#quick-start) and run it only after they agree. `godot-wingman setup --status` shows which AI apps are connected and changes nothing.
3. **Restart.** The AI app reads its MCP servers when it starts, so the person has to restart it. The tools are not there before that.
4. **Connect.** Call `get_status`. If no editor is running, call `launch_editor` with the folder that contains `project.godot`. For a new game call `create_project`. Both put the addon into the project.
5. **Look first.** `get_editor_state`, `get_scene_tree` and `take_editor_screenshot` show what is open.
6. **Turn on what the task needs.** Most toolsets are off to save context. Call `toggle_toolsets`, for example with `play` and `input` before playing the game.
7. **Check every change.** After a script: `get_logs` with levels `error` and `script_error`. After a visual change: a screenshot. After a gameplay change: run the game and play it.

If a change is denied, do not try it again in another way. Say what you want to do and ask.

By hand, for clients that use an `mcpServers` list:

```json
{
  "mcpServers": {
    "godot-wingman": { "command": "/path/to/godot-wingman" }
  }
}
```

VS Code, Codex and others use a different format: [docs/INSTALL.md](docs/INSTALL.md).

## Toolsets

| Toolset | Tools | On at start | What it is for |
|---|---|---|---|
| `core` | 21 | yes | Status, opening projects, toolset switching, checkpoints, running GDScript in the editor, logs and errors, editor screenshots, Godot documentation and guides. |
| `scene` | 12 | yes | The scene tree: open, create and save scenes; add, delete, duplicate, move, rename and select nodes; batch edits. |
| `inspector` | 4 | yes | Read and change node properties (position, texture, collision shape...) and groups, with undo. |
| `script` | 5 | yes | Create, read, edit, check and attach GDScript and C# scripts. Every change is checked by Godot's parser. |
| `project` | 10 | yes | Project settings, input map (keys and buttons for actions), autoloads (global singletons) and editor plugins. |
| `signals` | 3 | no | List, connect and disconnect signals between nodes (button pressed, body entered, timer timeout...). |
| `resources` | 3 | no | Create and edit resources: materials, collision shapes, gradients, themes, label settings and .tres files. |
| `filesystem` | 11 | no | List, read, write, search, move (with reference updates) and delete project files; dependencies; import options and reimport. |
| `viewport` | 2 | no | Switch the editor between 2D, 3D and Script, and render the scene from any angle. |
| `play` | 8 | no | Run and stop the game, pause it, step frame by frame, change its speed, and wait until something happens. |
| `input` | 6 | no | Play the game like a person: press and hold keys, actions and gamepad buttons, click, drag, type, timed sequences. |
| `game_inspect` | 8 | no | Look inside the running game: screenshots, frame series, live node tree, live values, method calls, GDScript, UI controls. |
| `debug` | 2 | no | The running game's printed output and errors with stack traces, and performance numbers. |
| `animation` | 8 | no | AnimationPlayer animations (tracks and keys for any property, sprite frames, 3D transforms, method calls, sounds), pose preview, and AnimationTree state machines. |
| `tilemap` | 5 | no | TileSets from tile sheets (with collision), placing and erasing tiles, terrain painting, and reading a level as a text grid. |
| `ui` | 4 | no | Menus and HUDs: build a tree of Control nodes in one step, anchor presets, theme overrides (colors, fonts, styles), and a layout check. |
| `3d` | 9 | no | Primitive meshes with materials and collision, sky and sun presets, collision for imported models, ready-made particle effects, baking navigation, camera presets, GridMap levels, measuring sizes (also 2D), aiming cameras and lights. |
| `shader` | 3 | no | Write .gdshader files (with compile errors), read their uniforms, set ShaderMaterial values. |
| `audio` | 3 | no | Audio buses and effects (Music, SFX, reverb...) and sound file details. |
| `export` | 3 | no | Export presets, export template check, and building the finished game for Windows, Linux, macOS, Web, Android. |

Every tool with its arguments: [docs/TOOLS.md](docs/TOOLS.md).

## What it does

Godot Wingman works inside the open Godot editor, through an addon:

- **Live changes with undo.** Scene and inspector changes happen in the open editor and go through Godot's undo history, so you can press Ctrl+Z.
- **Seeing.** Screenshots of the editor window, the 2D/3D viewport and the running game, with camera control.
- **Playing.** Real input events: holding keys, timing, sequences, frame stepping and "wait until a condition is true".
- **Godot knowledge.** The class reference of the Godot version you have installed, plus the classes of your GDExtensions and scripts.
- **Fallback.** When no tool fits, the AI can run GDScript inside the editor.
- **You stay in control.** The Godot Wingman panel, a tab next to the Inspector, lists every change the AI made and can put scripts, scenes, resources and settings back to how they were before any of them.
- **Checkpoints, like the saves of a game.** Godot Wingman saves one by itself every 10 minutes while something changes and before every run of the game, and you or your AI can save one with a name ("Boss fight works"). Go back to any of them from the panel, also after closing Godot, or compare two of them. How things are now is saved first, so going back can be undone too. Images, sounds and models are not included. [More](docs/INSTALL.md#checkpoints).
- **See what the AI changed.** Every change is one line in the panel's chat. Click it to see the old and the new code, or the nodes of a scene, and to go back to before it. The Checkpoints tab lists the changes of the last 30 days by date.
- **You and the AI stay in step.** When you press Ctrl+Z, change something by hand or go back in the panel, the AI is told with its next step, so it does not keep working on a state that is gone.
- **Several AIs, one editor.** AIs working in the same editor (for example Claude Code and Cursor) can tell each other what they are about to change. On the panel's My apps tab you talk to one AI or to all of them, attach files, nodes and screenshots, and read their answers with formatting. An AI you ask to listen to you there gets your messages right away.
- **Wingman AI**: an AI built into the panel, so you do not need an AI app of your own. It runs on [OpenCode](https://opencode.ai) (open source) and starts with a free model that needs no account; you can also use your own API key. If OpenCode is not on your computer, the panel downloads it when you press the button. See [the installation guide](docs/INSTALL.md#wingman-ai-the-ai-built-into-the-panel).
- **Small context.** 130 tools in 20 toolsets: scene, inspector, script, project settings, signals, resources, file system, viewport, playing the game, input, live game inspection, debugging, animation, tile maps, UI, 3D, shaders, audio and export. The AI turns on only the groups it needs. Every tool is listed in [docs/TOOLS.md](docs/TOOLS.md). See also the [changelog](CHANGELOG.md).

<p align="center">
  <img src="docs/images/editor.png" alt="The Godot editor with the Godot Wingman panel in the right dock: a chat with Claude Code and the change it made" width="880">
</p>

## Permission modes

| Mode | What the AI may do |
|---|---|
| `full` (default) | Use every enabled tool. |
| `confirm` | Look freely. Before every change, Godot shows what the AI wants to do (for GDScript, the whole code) and you click Allow or Deny. |
| `read-only` | Only look. Tools that change files, run GDScript, start the game or send input are hidden. |

Set the mode when you add Godot Wingman to your AI client (`--mode`, see the [installation guide](docs/INSTALL.md)), or in Godot in the Godot Wingman panel, where every connected AI has its own mode: for example one AI that plans with read-only and one that codes with full access. If the two differ, the stricter one applies. In the dialog you can also allow one tool for the rest of the session, so a long series of similar changes does not ask every time.

## Languages

- **GDScript**: fully supported.
- **C#**: the AI can write and edit C# scripts when the project is opened with the .NET build of Godot.
- **GDExtension (Rust, C++)**: the AI sees the classes your extensions add, with their properties, methods and signals.

The main end-to-end tests use a GDScript project. Every night, and before each release, separate tests also check a C# project (Godot .NET 4.7.2: a C# script is written, built with `dotnet build`, attached and run in the game) and a GDExtension written in Rust with godot-rust (its class is documented, added to a scene, edited and called in the game).

## Privacy

Godot Wingman runs on your computer: no accounts, no cloud. The only thing it can send are **anonymous usage counts, and only if you say yes** once in Godot: which tools ran, how often, and which kinds of errors they had, never your project, files or prompts. [Exactly what is sent](docs/TELEMETRY.md).

To tell you about new versions, it downloads the list of Godot Wingman releases from GitHub at most once a day, like opening the releases page in a browser. Nothing is sent with it. Turn it off with `--no-update-check`.

Your AI client is a different matter: what the AI reads through Godot Wingman (code, scenes, screenshots, errors) goes to the AI model you use, under that provider's rules. Only a model running on your own computer keeps everything local.

## How it works

```
AI client ──stdio──▶ godot-wingman (MCP server)
                          │  WebSocket on 127.0.0.1, secret token
                          ▼
                    Godot editor + Godot Wingman addon
                          │  Godot's own debugger channel
                          ▼
                    Your running game (only when started from the editor)
```

The addon only runs in the editor. It is never part of an exported game.

## Common problems

| What you see | What to do |
|---|---|
| The AI has no Godot Wingman tools | Restart the AI app. Then run `godot-wingman setup --status` |
| A tool says it cannot reach the editor | Call `get_status` again. If no editor is listed, call `launch_editor` |
| Godot is not found | `godot-wingman doctor` lists the Godot versions it finds |
| A tool from the list is missing | Its toolset is off (`toggle_toolsets`), or the mode is `read-only` |
| The addon is older than the program | `install_addon` updates it and restarts Godot |

## Development

Requires [Bun](https://bun.sh) and Godot.

```
bun install
bun run test          # unit tests + end-to-end tests against a real headless Godot
bun run test:unit     # only the unit tests, no Godot needed
GODOT_WINGMAN_WINDOWED=1 bun test tests/windowed   # with a real editor window
bun run lint          # Biome
bun run typecheck
bun run build         # standalone executables for every platform in dist/
bun run start         # run the server from source
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

[GNU AGPL-3.0](LICENSE). You may use, study, change and share Godot Wingman. If you distribute a modified version, or offer it to others over a network, you must share its source under the same license.

**Games you make with Godot Wingman are not affected.** The addon is an editor tool and is not included in exported games, so your game can use any license and be sold freely.

<details>
<summary><b>License questions</b></summary>

- **Can I sell a game I made with Godot Wingman?** Yes. Exported games do not contain the addon (a test checks this on every change), and your game's code and assets are yours.
- **Is the code the AI writes for me under the AGPL?** No. The AGPL covers Godot Wingman's own files: the server and the `addons/godot_wingman` folder. What you and the AI create in your project is yours.
- **Can I use it at work, in a company?** Yes. Using Godot Wingman does not oblige you to share anything.
- **May the `addons/godot_wingman` folder stay in my game's repository?** Yes. It keeps its own license; a copy of it is in that folder.
- **When do I have to share source code?** Only when you give Godot Wingman itself to others, changed or not, or let others use a changed version over a network. Then you share that version's source under the AGPL-3.0.

This is a summary, not legal advice; the [license text](LICENSE) is what counts.

</details>

## Unofficial project

Godot Wingman is a community project. It is not made by, affiliated with or endorsed by the Godot Foundation or the Godot Engine project. "Godot" is a trademark of the Godot Foundation.
