# Godot Asset Store text

Paste these into the store form. Images load from the GitHub repo, so they show once main is pushed.

## Summary (limit 500, this one is 402)

Your AI, working inside the Godot editor. It builds scenes, writes and checks GDScript and C#, plays your game with real key presses and fixes what breaks, while you watch and can undo any step. Use Claude, Codex, Cursor, GitHub Copilot or another MCP app, or the built-in Wingman AI with a free model and no account. Free, open source, runs on your computer. Usage counts are sent only if you say yes.

## Description

![Godot Wingman: let your AI use the Godot editor](https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/docs/asset-store/description/hero.png)

**[Website](https://wingman.albis.dev)** · **[Quick start](https://github.com/Godot-Wingman/godot-wingman#quick-start)** · **[GitHub](https://github.com/Godot-Wingman/godot-wingman)** · **[Report a bug](https://github.com/Godot-Wingman/godot-wingman/issues)** · Contact: [wingman@albis.dev](https://wingman.albis.dev/#contact)

**Stop copying code out of a chat window.** Godot Wingman lets your AI work in your open Godot editor, the way you would: it looks at the scene, adds nodes, writes the script, runs the game, plays it, reads the errors and fixes them. You watch it happen.

### Things you can ask

- *"Build a level with the tiles in art/."*
- *"Add a player that runs and jumps, coins and a score. Then play it."*
- *"The game crashes when I pick up a coin. Find out why."*
- *"Make a main menu with Start and Quit."*
- *"Make the camera follow the player and add rain."*

## Two ways to use it

**Your own AI app.** Claude Code, Claude Desktop, Codex, Cursor, Windsurf, GitHub Copilot in VS Code, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent and other apps that speak MCP.

**No AI app? Wingman AI is built in.** Open the **Wingman AI** tab and type. It starts with a free model that needs no account, or uses your own API key. The free models belong to OpenCode, which sets a usage limit. It shows every step it takes and can ask before each change.

![Talk to your AI without leaving Godot](https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/docs/asset-store/description/chat.png)

## It plays your game

The AI does not stop at writing code. It runs your game, holds keys, clicks, steps frame by frame, takes screenshots and reads the errors, then fixes what it finds.

![A game played through Godot Wingman: a town, a merchant and a forest](https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/docs/images/gameplay.gif)

## You stay in control

![Every change in one list, Ctrl+Z still works](https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/docs/asset-store/description/changes.png)

- Scene and Inspector changes go through Godot's undo history, so Ctrl+Z works.
- One button takes the project back to how it was before any step.
- Checkpoints, like the saves of a game: one every 10 minutes while something changes and one before every run of the game, plus the ones you or your AI save with a name. Compare any two of them.
- Per AI: **Full access**, **Ask first** (Allow or Deny each change) or **Read-only**.
- When you undo or edit by hand, the AI is told, so it does not overwrite your work.
- Several AIs can work in the same editor and tell each other what they are changing.

## What the AI can do

130 tools, switched on in groups so the AI's context stays small.

- **Scenes:** nodes, Inspector properties, signals, resources, groups, autoloads.
- **Scripts:** write and edit GDScript and C#. GDScript is checked by Godot's own parser before it is saved.
- **Play and debug:** run the game, play it with real input, look inside the running game, read errors.
- **2D, 3D and more:** tile maps and terrains, animations, menus and HUDs, cameras, particles, navigation, shaders, audio.
- **Finish:** project settings, input actions, and exporting the game.
- **Right answers for your version:** it looks things up in the documentation of *your* Godot instead of guessing.

## How it works

![Your AI app talks to a small server on your computer, which talks to the add-on in your editor](https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/docs/asset-store/description/how.png)

## Get started in 4 steps

1. Enable the plugin in **Project Settings > Plugins**.
2. Open the **Wingman** tab next to the Inspector (right side of the editor). On **My apps**, click **Connect AI apps**. No AI app? Use the **Wingman AI** tab.
3. If the small companion program is missing, the panel shows a one-line installer. Then click **Connect** next to your AI app and restart it.
4. Ask your AI to open your Godot project.

## Good to know

- **Price:** free and open source (AGPL-3.0). Your AI app has its own price, as before.
- **Privacy:** anonymous usage counts are sent only if you say yes. What your AI reads goes to its model's provider; Wingman AI sends your messages to the provider of the model you pick, and free models may keep your messages or train on them.
- **Downloads:** Wingman AI runs on [OpenCode](https://opencode.ai) (open source). If it is not on your computer, the panel downloads it from OpenCode's GitHub releases only when you press the button, and checks it first.
- **Your games:** the add-on is an editor tool and is never included in exported games, so what you make is yours, under any license.
- **Versions:** Godot 4.5 and newer, tested up to 4.8. GDScript and C#. Windows, macOS and Linux.
- **Questions or ideas:** write to [wingman@albis.dev](https://wingman.albis.dev/#contact) or open an issue on GitHub.

[![Using Godot Wingman? A short review helps other Godot developers find it.](https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/docs/asset-store/description/review.png)](#reviews)

*Godot Wingman is a community project, not made by, affiliated with or endorsed by the Godot Foundation.*
