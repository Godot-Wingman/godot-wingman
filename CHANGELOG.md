# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com), and versions follow [Semantic Versioning](https://semver.org). Versions below 1.0 may contain breaking changes.

## [Unreleased]

## [0.6.3] - 2026-12-28

**Fewer calls fail, and when one does, we can see why.** The usage counts showed that editing scripts and setting values failed most often, but not the reason. The causes we could find are fixed, and people who allow it now share the kind of error too.

Updating? Update the program too: `godot-wingman update`.

### Editing scripts

- `edit_script` takes several replacements in one call (`edits`) and checks the script once, at the end. Before, a line that calls a new function was an error until the function was added too.
- Text that is the same apart from spaces and tabs, or that still has line numbers in front, is found when only one place fits. New code gets the indentation of the file.
- When the text is not there, the answer shows the lines that look most like it.
- `revert_on_error` no longer undoes an edit that somebody else made in the meantime.

### Setting values

- Values work the way AIs write them: `"100, 50"`, `"Vector2.ZERO"`, `"Color.RED"`, `"center"`, `"SIZE_EXPAND | SIZE_FILL"`, `position.x`, and lists or tables given as text.
- A value of the wrong kind is refused. Before, `"Vector2(10, 20)"` for a number quietly became 0.
- Points work as `"0, 3, 0"` or `{"x": 0, "y": 3, "z": 0}` in every tool, and one name works where a list of names is expected.
- Fields an AI fills in without using them (`""`, `null`) no longer make a call fail.

### Files changed outside Godot

- Scripts and new classes that an AI wrote with its own file tools are known at once. Before, Godot worked with the old ones until its window was clicked.
- **Saving no longer undoes a change made to the scene file outside Godot.** `save_scene`, `run_game` and `export_project` stop and say so; `save_scene` with `overwrite: true` saves anyway.
- `open_scene` loads a scene again when its file was changed outside. Changes that are not saved yet stay.
- Looking up a newer script file leaves text alone that you typed in the Script editor and did not save.

### Other fixes

- Several questions about Godot classes at the same time, right after installing, no longer fail.
- `get_tree()`, `get_node()` and `get_nodes_in_group()` work in `execute_editor_script` and `execute_game_script`, and so does an EditorScript with `_run()`.
- A long checkpoint name is shortened instead of refused.

### Usage counts

- **Why calls failed can be shared too, as a fixed code** such as `edit_script: TEXT_NOT_FOUND`. It never holds names, paths, code or the text of a message: [what is sent](docs/TELEMETRY.md). It has its own switch, and a yes from before does not cover it: the addon asks once more.
- Calls that were refused because of a wrong or missing field now count as failed. They were not counted before, so the numbers of 0.6.3 are not comparable with older ones.

## [0.6.2] - 2026-12-24

**An old addon no longer stays old.** The program does not wait for the Asset Store: update it with `godot-wingman update`, restart your AI app, and your AI updates the addon in your project.

- **Your AI updates an old addon by itself.** When the open project has an older addon than the program, the AI is told as soon as it connects, and `install_addon` then saves your open scenes and scripts, updates the addon, restarts Godot and connects again. An AI that overlooks it cannot change the project until it has tried the update or you said no. Before, you had to restart Godot yourself.
- The update changes nothing while your game runs, while another AI is in the middle of a change, while a new scene was never saved, or while an open scene is write-protected. Another AI waits during the restart instead of opening the project a second time.
- An update replaces all files of the addon, because old and new files do not work together. Before, files that were replaced by hand, for example from the Asset Store, stayed old while the answer said "updated". Files that were changed are copied to `.godot/godot_wingman/replaced-addon-files` first.
- **Godot stays open when Codex closes.** On Windows, Codex closes everything it started, so a Godot opened with `launch_editor` vanished with it, together with unsaved work.
- `execute_editor_script` and `execute_game_script` also work in projects that treat untyped code as an error.

## [0.6.1] - 2026-12-23

**The tools do what they say.** Use this instead of 0.6.0, where mouse presses in your game could land in the wrong place.

Two AI testers went through the tools and looked at the saved file and at the running game instead of believing the answer. The mistakes they found are fixed, and their checks are now tests that run with every change.

Updating? Update the program too: `godot-wingman update`.

### Playing the game

- A mouse button pressed after `mouse_move` lands where the mouse was moved. It landed where your own pointer rested, so holding the button on a tree or an enemy did nothing.
- `click_ui_element` clicks the button it was asked for, also inside a moved `CanvasLayer`, a `SubViewport` or a game in another language. It refuses hidden, disabled and covered controls. Before, it could press the button underneath and report success.
- `mouse_drag` takes the seconds it was asked for, and drags report the moved distance and the held button like a real mouse.
- Shift, Ctrl and mouse buttons that are held count for the next inputs, `type_text` keeps accents, emojis and new lines, and `key:Ctrl++` works.
- Waits that count frames have enough time in a slow game. When an input sequence does run out of time, the rest is cancelled and the keys are let go.
- `capture_frames` names the time each picture was really taken.

### Changes that got lost

- **Undo of `delete_nodes` brings the nodes back for good.** They came back in the editor, but the next save left them out of the file.
- Changes to nodes inside an instanced scene are refused, with the way to do it. Before, they were gone after the scene was opened again.
- `create_resource` and `create_tileset` do not replace an existing file. The new `overwrite` field does, and open scenes then use the new file.
- `create_scene` with `overwrite` shows the new scene when the old one is open. Before, the next save put the old one back.
- `write_file` on a resource or scene the editor has open updates it there, so Godot does not write the old one back.
- A scene can no longer be placed inside itself, and `save_scene` says so when Godot could not write the file.
- `close_scene` does not throw away a scene that was never saved.
- Undo also restores the exported values of a removed script, the layout of a control, and resource files on disk.

### Changes that did not happen, or were wrong

- A misspelled part of a property, such as `shape:radus`, a value for an empty slot, and a node or resource of the wrong class are errors now. Before, Godot ignored them and the tool said "ok".
- A resource and its settings work in one call: `{"shape": "CircleShape2D", "shape:radius": 24}`.
- Renaming or moving a node also updates the animations and node paths that point to it.
- `move_file` updates relative paths such as `preload("player.gd")`, finds binary scenes and `uid://` references, and leaves files with similar names alone.
- `set_project_settings` changes nothing when one value is wrong, warns about settings Godot does not have, and keeps whole numbers whole.
- Input actions work with every gamepad, not only the first one.
- `add_autoload` refuses scripts that are not nodes and names that are already a class.
- `connect_signal` writes a method that fits the signal and the extra values, in the indentation of the script, and leaves a broken script alone.
- `edit_script` works on files with Windows line endings and keeps them.
- Tilemaps: cells outside the map, missing alternative tiles and terrains without tiles are errors. Before, they counted as placed.
- 3D: `look_at` keeps the scale, collision shapes fit stretched meshes, and `generate_collision` refuses a falling body that would leave its model behind.
- A new camera is the one the game uses, and a baked navigation can be undone.
- `render_view` shows changes that are not saved yet.
- `set_main_screen` also opens the Asset Store, the new name of AssetLib in Godot 4.7, and says so when the editor did not switch.
- An audio bus can send to a bus on its right: the other bus is moved, because Godot only allows a bus on the left.
- Many smaller ones: containers that place their controls (a note says so), groups that start with `_`, plugins in nested folders, nodes added inside an instance in `get_scene_tree`, and `global_position` in `add_node`.

## [0.6.0] - 2026-12-23

**Do not use this version.** Mouse presses in a running game can land in the wrong place, and undoing a deleted node can lose it. Fixed in 0.6.1.

**Checkpoints, a simpler panel, and a fix for new installs that did not start.**

Updating? Update the program too: `godot-wingman update`. If 0.5.0 never connected for you, run the [install command](https://github.com/Godot-Wingman/godot-wingman#readme) again.

### Highlights

- **New installs start.** On a computer that never had Godot Wingman before, 0.5.0 could close right after it was started, so the AI app never got a connection. Seen on Windows with Bun 1.4.5.
- **Points, colors and lists arrive in Godot.** A polygon, line or collision shape written as `[[x, y], ...]` became a list of zeros while the tool said "ok".
- **Checkpoints, like the saves of a game.** One is saved every 10 minutes while something changes and one before every run of the game, and you or your AI can save one with a name. Go back to any of them, or compare two.
- **See what the AI changed.** Every change is one line in the panel's chat. Click it for the old and the new code, or the nodes of a scene, and to go back to before it. The Checkpoints tab keeps the changes of the last 30 days, with a folder for each day.
- **A simpler panel.** Fewer boxes, colors and buttons. The app you talk to is a name at the top; a click shows the others.
- **Going back also takes back scene changes that were not saved to disk.** Before, nodes an AI had added stayed in the open scene.
- **The first change in a big project is no longer stuck.** In a test project with 10,000 small files it took about 17 seconds before, and under 2 seconds now.
- **Broken scripts are reported as errors**, and `edit_script` can undo them.
- **Read-only and Ask first now cover `install_addon`, `create_project` and `update_godot_wingman`.** `launch_editor` still installs the addon when it opens a project, in every mode.

### Added

- Checkpoints:
  - Three new tools, 130 in total: `save_checkpoint`, `list_checkpoints` and `go_back_to_checkpoint`. Going back always asks you first, also with full access, and shows which files change.
  - The Checkpoints tab (before: Changes) has the list: save one with a name, go back to one, compare it with the project now or with another one, rename or delete it.
  - Between the checkpoints it lists what the AIs changed, with the old and the new code. Every day is a folder, and the list is still there after you close Godot.
  - The state before is saved first, so going back can be undone. This is also so for "Go back to before this step" in the panel.
  - The newest 10 of each automatic kind (every 10 minutes, before a run) are kept. Named ones stay until you delete them.
  - They are in the project's `.wingman` folder, which Git ignores and which is never exported. Images, sounds and models are not included.
- The chats of the panel show every change of an AI as one line, like `player.gd +1 −1` or `main.tscn 1 node`. A click opens the old and the new lines, or the nodes and their properties, with "Open file" and "Go back to before this". Wingman AI's steps show it too.

### Changed

- The panel: flat tabs instead of buttons in colored frames, one name instead of a row of app buttons, the permission mode inside the message box, and your messages in a plain grey box. When an app does not read your message by itself, the chat says so and what to do.
- The "Clear list" button is gone: the list of changes keeps itself to 30 days.
- A tool refuses fields it does not know and names the ones it takes. Before, it ignored them and said "ok".
- A game the AI started goes on after a script error, and the error comes back as `new_errors` in the next answer. Before, the game froze until somebody pressed Continue in Godot.
- The panel says which part is old when its version and the program's differ, and has a button that updates the program.
- "Connect AI apps" shows the apps you have first, has an Install button, and notices by itself when the program is installed.
- Opening or creating a scene shows the 2D or 3D view that fits it. A new scene with a `Control` root fills the screen, as in Godot's own menu.
- `get_properties` shows the settings of a resource inside the scene, such as the size of a collision shape.
- `edit_script` and `create_script` report a script Godot cannot parse as an error. The file is kept, unless `edit_script` is called with `revert_on_error`.
- `install_addon` and `create_project` follow the permission modes. In Ask first they need an open editor to ask you in.
- `update_godot_wingman` asks you in every permission mode, so it needs an open editor.
- `list_toolsets` names every tool, also in toolsets that are not enabled.
- In the panel's chat, an AI's answer has the full width and no box around it, and Send is an arrow. The chat stays where you are reading when something new arrives.
- The question before going back says what happens with which files, and has "Go back" and "Cancel" instead of "Allow" and "Deny".
- The telemetry question comes about 10 minutes after an AI first connects, and does not block the editor.
- Telemetry counts calls you did not allow apart from errors, and counts nothing before you say yes.

### Fixed

- `doctor`, `telemetry` and `install` no longer stop halfway without a message when a settings file does not exist yet.
- Lists for typed arrays like `Array[Vector2]` or `Array[PackedScene]` are converted item by item. Before, the property stayed empty.
- `{"type": "RectangleShape2D", "size": [32, 48]}` sets the size. Before, only settings inside `properties` were used.
- Setting `anchors_preset` moves the control.
- A word where a number belongs is an error instead of a zero.
- The connection works when all ports from 6550 to 6599 are taken.
- On Godot 4.5 and 4.6, `close_scene` asks before it drops unsaved changes, and `get_editor_state` lists unsaved scenes.
- After Godot crashed, `launch_editor` opens the project again instead of looking for the closed editor.
- `move_file` keeps open scenes, the main scene and the loaded files right, and refuses to move a scene with unsaved changes.
- `call_game_method` converts the arguments to the types the method takes, and says so when they do not fit.
- `list_files` can continue a long list with `offset`, `list_autoloads` gives the file of each autoload, and `validate_script` refuses files that are not scripts.
- `reimport_files` waits for a new image instead of now and then calling it "not importable".
- Codex setup adds the longer time limit to an older entry too.
- Going back takes back changes in open scenes that were not saved to disk, also in scenes open in another tab.
- Go back no longer deletes a file that was over 2 MB and became smaller, no longer brings back old content for a file changed twice within one second, and reports files it cannot bring back instead of emptying them.
- The editor no longer stutters while Wingman AI writes a long answer, and its chat stays where you are reading.
- The Allow button on an AI's card in the panel no longer also answers an open "Go back" question.
- Several tool calls sent at once by one AI no longer show it as several AIs in the panel.
- A tool that broke down inside Godot is reported as failed, not as a success with no result.
- `batch_edit` that stops partway is reported as failed, and says how many operations ran, failed and were skipped.
- `attach_script` refuses a file that is not a script.
- Changes of an AI in a binary scene (`.scn`) are in the list of changes too. What changed cannot be shown there, and going back does not undo it.
- `move_file` no longer rewrites references to other files or folders whose names only start the same (`res://ui` and `res://ui_old`). `delete_file` no longer counts those as uses.
- `save_scene` with a path checks that the scene was saved, and replaces another file only with `overwrite`.
- `get_scene_tree` and `get_game_tree` give the total number of nodes and say when the list is cut.
- Writing a file right after a move, or of a kind Godot does not list, no longer takes 20 seconds.
- Claude Code setup keeps your server options (like `--mode read-only`) and environment variables.
- A `wait_until` step that times out is `WAIT_TIMED_OUT`, an unknown input action lists the actions that exist, and the `input_sequence` example is valid JSON.

### Security

- The file, script, scene and resource tools only take paths inside the project. `read_file` and `read_script` could read any text file on the computer, also in read-only mode.
- `write_file`, `move_file` and `delete_file` leave the project file, the addon and the `.godot` and `.wingman` folders alone. `write_file` does not replace an open scene with unsaved changes.

## [0.5.0] - 2026-12-17

**Do not use this version.** On a computer that never had Godot Wingman before, it can close right after it starts. Fixed in 0.6.0.

**An AI built into Godot, and a new panel on the right side of the editor.**

Updating? Update the program too: `godot-wingman update`.

### Highlights

- **Wingman AI: no AI app needed.** Open the new tab and type. It starts with a free model and no account, or uses your own API key.
- **A panel that sits next to the Inspector.** Three tabs: My apps, Wingman AI and Changes.
- **127 tools.** New ones for cameras, GridMaps, particles and navigation.
- **Usage counts only if you say yes.** Off until then.

### Added

- **Wingman AI**, built into the panel:
  - Runs on [OpenCode](https://opencode.ai) (open source). If it is not on your computer, **Download and start** fetches version 1.19.6 from OpenCode's GitHub releases and checks it against a fixed checksum.
  - Switch models, or use your own OpenRouter, Anthropic, OpenAI or Google key. The key stays on your computer and never goes into the project.
  - Shows each step it takes, with the same Full access, Ask first and Read-only modes as other AIs.
  - Uses only Godot Wingman's tools and OpenCode's own, not the tool servers in your OpenCode settings.
- **Four new tools** in the `3d` toolset:
  - `setup_camera`: a 2D follow or fixed camera, or a 3D third-person, top-down or side view.
  - `add_gridmap`: a GridMap of colored blocks, filled with boxes of cells.
  - `add_particles`: fire, smoke, sparks, rain, snow, dust or an explosion, undone in one step.
  - `bake_navigation`: bakes a 2D or 3D navigation region and reports the polygon count.
- **Say how you pay for your AI** with `godot-wingman billing api` or `billing subscription` (or `GODOT_WINGMAN_BILLING`). With an API key, AIs listen to the Godot chat only when you ask them to, and stop after about 15 quiet minutes.
- **Anonymous usage counts, off until you say yes:** version, operating system, Godot version, AI app name, and how often each tool ran and failed. Never project names, paths, prompts, content or your IP address. The addon asks once, and closing that window counts as No. Turn it on or off under Privacy in the panel or with `godot-wingman telemetry on|off`; `GODOT_WINGMAN_NO_TELEMETRY=1` or `DO_NOT_TRACK=1` always wins. The counts go to our own Cloudflare Worker (`wingman-stats.albis.dev`, code in `telemetry-worker/`). [What is sent](docs/TELEMETRY.md)

### Changed

- The panel moved from the bottom of the editor to the right dock. A gear opens the settings: your AI apps, Wingman AI and privacy.
- **My apps** has one chip per connected AI, and **Everyone** writes to all of them. Questions that need your OK appear above the chat with Allow and Deny.
- AIs keep listening after a task, so a message typed in the panel reaches an idle AI, if the AI follows that instruction. `wait_for_person_message` now waits 45 seconds per call by default instead of 280, which several AI apps cut off.
- On first use, the Wingman tab is brought to the front so you can find it.

### Fixed

- Godot 4.8: properties that accept several resource types (a collision shape, a mesh) can be set again. This also fixes `ShaderMaterial` on 2D nodes in older versions.
- Long chats are no longer cut off: messages past 200 move to `.godot/godot_wingman/chat-history.jsonl`.
- Updating the addon keeps the files you changed or added in its folder.
- An older Godot Wingman no longer overwrites a newer addon, and a linked addon folder is left alone.

### Security

- `activity.log` records only the time, the AI, the tool and the result, no longer scripts or node names.
- Linux and macOS: the file with the connection token is readable by its owner only and written atomically, and the token is compared in constant time.

### For developers

- The addon reports its message protocol and optional features (`bridge_protocol`, `capabilities`), so `get_status` and `godot-wingman doctor` can tell when the addon or the program is too old.

## [0.4.7] - 2026-12-11

### Added

- An **Images** checkbox on every AI card in the Godot Wingman panel. Turn it off for an AI whose model cannot see pictures: its screenshots and the pictures you attach in the chat come back as text, and it is told to read the scene with the text tools. The choice is kept per AI app in the project. `--images off` does the same for the whole server, and wins over the panel.
- `--images off` (or `GODOT_WINGMAN_IMAGES=off`) for AIs whose model cannot see pictures: screenshots and chat pictures are replaced by a short text that points to the text tools.
- `godot-wingman setup` and the Connect AI apps window now also set up Antigravity, Kimi Code and Qwen Code. Their settings files were checked against each app's documentation (linked in `docs/INSTALL.md`). OpenCode, Cline, Roo Code and Kilo Code are explained in `docs/INSTALL.md` only: their documentation could not be checked well enough to write their files automatically.
- `godot-wingman setup` and the Connect AI apps window also set up **Grok Build** (xAI's coding agent, `~/.grok/config.toml`) and **Hermes Agent** (Nous Research, `config.yaml` under `mcp_servers`). Hermes' YAML file is changed as text, so its comments stay; when the result would not read back exactly right, the file is left alone and setup says to add the entry by hand.

### Removed

- Gemini CLI is no longer set up by `godot-wingman setup` or listed in the Connect AI apps window, because Google has stopped developing it. Its section in `docs/INSTALL.md` is gone too. An entry that setup already wrote into `~/.gemini/settings.json` stays and keeps working as long as the app does.

### Changed

- The `toggle_toolsets` answer now says what to do when the AI app does not update its tool list while it runs (start with `--toolsets`).
- `attach_script`, `paint_terrain` and `add_mesh` no longer use `anyOf` in their input schema, which some AI apps and models cannot handle: `script_path` is an empty string to remove a script, `terrain` is a string (a name, or the index as text) and `size` is `[x, y, z]`. A unit test checks that no tool schema uses `anyOf` or `oneOf`.
- The addon zip no longer has a LICENSE at its root (the Godot Asset Store reviewers asked for this); the license with the copyright line stays inside `addons/godot_wingman/`.

## [0.4.6] - 2026-11-27

### Changed

- Chat tab takes less height: the To buttons sit next to the tabs, and the attach button, the AI's listening state and Send are inside the message box, which starts one line high.

## [0.4.5] - 2026-11-27

### Added

- Permission mode per AI: every connected AI has its own mode (Full access, Ask first, Read-only) on its card in the Godot Wingman panel. Each AI app keeps the mode last chosen for it in the project; apps seen for the first time get the mode set under the panel's settings button. An AI is told when its mode changes. "Allow for this session" in the approval dialog now applies to that AI only.
- AIs can be renamed in the panel, for example after the model they use, so two sessions of the same app are easy to tell apart. The other AIs see the new name.
- Chat with the AIs in Godot: the panel's Chat tab writes to every AI or to one of them (click its card), with attachments (project files and folders, selected nodes, a screenshot of the editor, files from the computer, also dragged in from the FileSystem and Scene docks). Messages show who wrote to whom, when, and whether the AI has read them; AI answers are shown as formatted Markdown with code blocks that can be copied, and res:// paths open the file. The chat is kept in `.godot/godot_wingman/chat.json` and stays out of exported games.
- `wait_for_person_message`: an AI the person asked to listen to them in Godot waits there for the next chat message and gets it right away, attached pictures included. Its card says Listening. `reply_to_person`: the AI answers in the chat.
- Connect AI apps links to the download page of apps that are not installed.

### Changed

- The Godot Wingman panel is redesigned: one card per connected AI on the left, with its name, app, connection time, changes, what it is doing now and its mode; the change list and the chat in two tabs on the right. The line "connected: claude-code (server mode: full)" is gone. Messages between AIs are no longer listed among the changes.
- Connect AI apps says "Connected and ready", "Installed, not connected yet" (with a Connect button) or "Not installed on this computer" instead of "Set up" and a greyed-out Configure button.

### Fixed

- Godot could crash while quitting with the addon enabled (seen with `--quit`): the addon now stops watching the undo history before the editor frees it.

## [0.4.4] - 2026-11-27

### Added

- **Connect AI apps** in the Godot Wingman panel: a window that lists the AI apps on this computer (Codex, Claude Desktop, Claude Code, Cursor, Gemini CLI, Windsurf, VS Code), shows whether Godot Wingman is set up in each, and has a **Configure** button per app. VS Code is set up for the open project (`.vscode/mcp.json`). When the Godot Wingman program is not installed, for example when only the addon was installed, the window shows the one-line installer with a Copy button and, on Windows and macOS, a button that runs it in a new terminal window.
- `godot-wingman setup --status` shows which apps are set up without changing anything, `--client <app>` sets up one app, and `--json` prints the result for programs.
- An installed Godot Wingman notes how to start it in `installation.json` in its data folder, so the panel can find it.
- The addon folder has a short README, and its LICENSE copy starts with a copyright line.

### Changed

- `godot-wingman-addon.zip` in the releases contains `addons/godot_wingman/` and `LICENSE`, the layout of the Godot Asset Store: unzip it into the project folder.

### Fixed

- `godot-wingman setup` writes the settings of the packaged (MSIX) Claude Desktop on Windows where that version reads them, `%LOCALAPPDATA%\Packages\Claude_<id>\LocalCache\Roaming\Claude`, instead of `%APPDATA%\Claude`, which it ignores ([anthropics/claude-code#26073](https://github.com/anthropics/claude-code/issues/26073)).

## [0.4.3] - 2026-11-27

### Fixed

- `step_frames` ran one physics frame less than asked, and none for `count: 1`, because the game was paused again before the last frame was processed. An input sent while paused now reaches the game on the next stepped frame.
- `execute_game_script` with code that does not compile no longer freezes the game: Godot stopped the game in its debugger, so the tool waited until its timeout and later calls hung. The editor now compiles the code first and returns the errors right away.

## [0.4.2] - 2026-11-27

### Fixed

- `godot-wingman setup` no longer reports Gemini CLI, Windsurf or Cursor as set up when only a folder of theirs is left: such folders stay after an app is removed, and other apps create them too (Antigravity creates `~/.gemini` and `~/.codeium/windsurf`). An app now counts as installed when its command is on the PATH, its program folder exists, or it has written its own settings file.

## [0.4.1] - 2026-11-26

### Changed

- The installers use [Bun](https://bun.sh) when it is installed, or install it, and then download a 1-2 MB `godot-wingman.js` instead of the 100 MB executable. The executable is still in every release and is used when Bun cannot be (or with `GODOT_WINGMAN_USE_EXECUTABLE=1`).
- `godot-wingman setup` changes an existing entry that starts Godot Wingman another way, and keeps its options such as `--mode`.
- Updates replace the same kind of file that is installed (bundle or executable).
- The landing page is dark and lives at https://godot-wingman.pages.dev.

## [0.4.0] - 2026-11-26

### Changed

- The project is now called Godot Wingman (it was Godot Pilot). The executable is `godot-wingman`, the addon folder is `addons/godot_wingman`, and the environment variables start with `GODOT_WINGMAN_`. Installing the addon removes the old `addons/godot_pilot` folder. Versions 0.1 to 0.3 cannot update themselves to this one: install it again with the one-line installer.
- Opening the executable by hand explains what it is and offers to run setup, instead of showing an empty window.
- The Windows executable shows its name, description and version in its file properties.

## [0.3.0] - 2026-11-26

### Added

- `create_project`: the AI creates a new, empty Godot project (name, renderer) and opens it.
- One-line installers for Windows (`install/install.ps1`) and macOS/Linux (`install/install.sh`): download the newest release, check its checksum, install it and run setup. Files downloaded this way get no "unknown app" warning.
- `godot-wingman setup` adds Godot Wingman to Codex, Claude Desktop, Claude Code, Cursor, Gemini CLI and Windsurf, keeping a copy of each changed settings file. Codex gets a longer tool timeout.
- README in Spanish, Portuguese (Brazil), German, French, Russian, Simplified Chinese, Japanese and Korean.

## [0.2.0] - 2026-11-26

### Added

- News for the AI at the end of its tool results: when the person undoes or redoes a change (saying whether it was that AI's change), changes things by hand, or goes back to an earlier step in the panel.
- Several AIs in one editor: they are told when another AI connects or leaves, can message each other with the new `tell_other_ais` tool, and an AI that connects later gets the recent messages. The person can write to the AIs from the Godot Wingman panel.
- Update check: at most once a day the server reads the list of releases from GitHub and tells the AI about a newer version. The new `update_godot_wingman` tool and the `godot-wingman update` command install it after checking its SHA-256 checksum. Off with `--no-update-check`.
- Releases include a `SHA256SUMS` file.
- End-to-end tests with a C# project and a Rust GDExtension, run every night and before releases.
- The addon folder contains a copy of the license.

## [0.1.0] - 2026-11-26

### Added

- MCP server (Bun, TypeScript) shipped as a single executable per platform, with the Godot addon built in.
- Godot editor addon with a localhost WebSocket bridge, secret token and an editor registry, so the server finds running editors by itself.
- Toolsets that can be switched on and off while running, with profiles (`minimal`, `default`, `edit`, `2d`, `3d`, `play`, `all`).
- Permission modes `full`, `confirm` (Allow / Deny dialog in the editor) and `read-only`.
- Core tools: `get_status`, `launch_editor`, `install_addon`, `select_editor`, `list_toolsets`, `toggle_toolsets`, `get_editor_state`, `execute_editor_script`, `get_logs`, `take_editor_screenshot`, `get_class_docs`, `search_docs`, `get_guide`.
- Godot class reference taken from the installed Godot version, plus live class information for GDExtension and script classes.
- Guides for the AI: workflow, editor scripts, C# and GDExtension.
- Editing toolsets, all undoable with Ctrl+Z where the editor supports it:
  - `scene`: scene tree, open/create/save/close scenes, add/delete/duplicate/move/rename/select nodes, batch edits.
  - `inspector`: read and set properties with automatic type conversion and sub-properties (`shape:radius`), reset, groups.
  - `script`: create, read, edit, validate and attach GDScript and C# scripts; GDScript is checked by Godot's parser and the open Script editor is updated.
  - `project`: project settings, input map, autoloads, editor plugins.
  - `signals`: list, connect (adds the handler method to the script) and disconnect.
  - `resources`: create and edit resources and .tres files.
  - `filesystem`: list, read, write, search, move with reference updates, delete to the trash, dependencies, import options, reimport.
  - `viewport`: switch main screens and render the scene from any angle without moving the editor camera.
- Playtesting toolsets:
  - `play`: run and stop the game, pause, step frames, time scale, wait until a condition is true.
  - `input`: real input events (keys, actions, gamepad, mouse clicks and drags, typing, timed sequences, clicking UI by text), timed inside the game.
  - `game_inspect`: screenshots, frame series, live node tree and values, method calls, GDScript in the game, UI control list.
  - `debug`: game output and errors with stack traces, performance monitors.
- Building toolsets:
  - `animation`: create and edit AnimationPlayer animations (any property, 3D transforms, method calls, sounds) with type-checked keys, pose preview, AnimationTree state machines.
  - `tilemap`: TileSets from tile sheets (empty cells skipped, optional collision), placing and erasing tiles, terrain painting, levels shown as a text grid.
  - `ui`: build a whole tree of Control nodes in one step, anchor presets, theme overrides, layout check that points out broken controls.
  - `3d`: primitive meshes with material and collision, sky and sun presets, collision from imported models, measuring nodes (2D too), aiming cameras and lights.
  - `shader`: write .gdshader files with compile errors, read uniforms, set ShaderMaterial values.
  - `audio`: audio buses and effects, sound file details.
  - `export`: export presets, export template check, building the game in a separate Godot process.
- An export plugin keeps the addon out of exported games.
- `launch_editor` keeps Godot's console output in a log and shows its end when startup fails.
- `input_sequence` steps can wait for game conditions (`wait_until`), and inputs still held when a sequence ends or fails are released.
- Godot Wingman panel in the editor: connected AIs, permission mode for the project (the stricter of the panel and `--mode` applies), and a list of every change the AI made with its result, also written to `.godot/godot_wingman/activity.log`.
- Going back: before every change, the project's text files (scripts, scenes, resources, settings, import options) are remembered, and the panel can put them back to how they were before any step.
- The approval dialog of `confirm` mode shows the AI, the tool and every argument in full (code in a scrollable box), and can allow one tool for the rest of the session.
- A wrong node path suggests nodes with a similar name.
- Clear errors when the editor closes or crashes during a request.

### Fixed

- The addon really stays out of exported games now: Godot's own GDScript export step packed the addon's scripts before the export filter could skip them. The addon folder now has a `.gdignore` file, and a test checks the exported pack.
- The game bridge leaves `project.godot` as soon as the game runs, so an export made while the game runs cannot list it.
- Screenshots and renders no longer wait forever when the editor is idle and draws no new frames.
- Godot 4.7 no longer logs a Unicode error for every message the addon sends.
- Taps are held for at least two physics ticks, so games that read `is_action_just_pressed()` in `_physics_process` do not miss them on high refresh rate screens.
- `reimport_files` and `write_file` also work for files in folders the editor has not scanned yet.
