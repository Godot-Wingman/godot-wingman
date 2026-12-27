# Tools

Godot Wingman has 130 tools in 20 toolsets. This page is generated from the code (`bun run scripts/generate-tools-doc.ts`), so it always matches the version it ships with.

Only some toolsets are visible at the start, to save the AI's context: `core`, `scene`, `inspector`, `script`, `project`. The AI turns the others on with `toggle_toolsets` when the task needs them, or you start the server with `--toolsets`.

Access: **read** only looks, **write** changes the project or editor (undoable with Ctrl+Z in most cases), **setup** opens the editor. In `read-only` permission mode only read and setup tools are visible. `update_godot_wingman` asks you in every mode. A tool marked destructive can delete or overwrite something that is hard to undo. A `?` after an argument means it is optional.

| Toolset | Tools | On at start |
|---|---|---|
| [Core](#core) | 21 | yes |
| [Scene](#scene) | 12 | yes |
| [Inspector](#inspector) | 4 | yes |
| [Scripts](#script) | 5 | yes |
| [Project settings](#project) | 10 | yes |
| [Signals](#signals) | 3 | no |
| [Resources](#resources) | 3 | no |
| [File system](#filesystem) | 11 | no |
| [Viewport](#viewport) | 2 | no |
| [Play](#play) | 8 | no |
| [Input](#input) | 6 | no |
| [Game inspection](#game_inspect) | 8 | no |
| [Debug](#debug) | 2 | no |
| [Animation](#animation) | 8 | no |
| [Tilemaps](#tilemap) | 5 | no |
| [User interface](#ui) | 4 | no |
| [3D](#3d) | 9 | no |
| [Shaders](#shader) | 3 | no |
| [Audio](#audio) | 3 | no |
| [Export](#export) | 3 | no |

## core

Status, opening projects, toolset switching, checkpoints, running GDScript in the editor, logs and errors, editor screenshots, Godot documentation and guides. Always enabled.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `get_status` | Shows which Godot editors are running with the addon, which one the tools use, the permission mode and the enabled toolsets. | none | read |
| `create_project` | Creates a new, empty Godot project in a folder (new or empty), like "Create" in the Godot project manager, then opens it in the editor with the addon. | `project_path`, `name`?, `renderer`?, `allow_non_empty_folder`?, `open_editor`?, `godot_executable`?, `headless`? | write |
| `launch_editor` | Opens a Godot project in the editor and waits until the AI connection is ready. | `project_path`, `godot_executable`?, `headless`?, `wait_seconds`? | setup |
| `install_addon` | Installs the Godot Wingman addon in a project, or updates an old one (also when the person asks to "update the Godot Wingman addon"; update_godot_wingman updates this program instead). | `project_path`, `person_said_no`?, `restart_editor`? | write |
| `select_editor` | Chooses which running Godot editor the tools talk to, when several projects are open. | `project_path` | read |
| `list_toolsets` | Lists every group of tools with a description, whether it is enabled and the names of its tools. | none | read |
| `toggle_toolsets` | Turns groups of tools on or off. | `enable`?, `disable`?, `profile`? | read |
| `get_editor_state` | Returns what is going on in the editor: the open scene and all open scenes, unsaved scenes, selected nodes, whether the game is running, the main scene, the Godot version, and whether C# and GDExtensions are available. | none | read |
| `execute_editor_script` | Runs GDScript inside the Godot editor and returns the result. | `code`, `timeout_seconds`? | write |
| `get_logs` | Reads the editor's Output panel: printed messages, warnings and errors with file, line and stack trace. | `levels`?, `search`?, `from_id`?, `limit`? | read |
| `take_editor_screenshot` | Takes a picture of the editor so you can see what a person would see. | `view`?, `max_size`?, `format`? | read |
| `save_checkpoint` | Saves how the project is now, like saving a game: scripts, scenes (also changes not saved to disk yet), resources and settings. | `name` | write |
| `list_checkpoints` | The saved checkpoints of this project, newest first: id, name, who made it, when, and the first files that changed since the checkpoint before it. | none | read |
| `go_back_to_checkpoint` | Puts the project back to how it was at a checkpoint: changed files get their old content, text files made later are deleted, open scenes are reloaded. | `checkpoint_id` | write, destructive |
| `tell_other_ais` | Sends a short message to the other AIs connected to this Godot editor (for example Claude Code and Cursor working on the same game), so you do not change the same things at the same time or undo each other's work. | `message` | read |
| `reply_to_person` | Writes to the person in the chat of the Godot Wingman panel in the editor. | `message`, `files`? | read |
| `wait_for_person_message` | Waits until the person writes to you in the chat of the Godot Wingman panel, and returns their message (with attached pictures, files and nodes). | `timeout_seconds`? | read |
| `get_class_docs` | Returns the documentation of a Godot class for the exact Godot version in use: description, properties, methods with signatures, signals, enums. | `class_name`, `member`?, `language`? | read |
| `search_docs` | Searches class names, methods, properties and signals of the installed Godot version. | `query`, `limit`? | read |
| `get_guide` | Returns a short guide on how to do things well with these tools. | `topic` | read |
| `update_godot_wingman` | Updates this program, not the addon in a project (that is install_addon). | none | write |

## scene

The scene tree: open, create and save scenes; add, delete, duplicate, move, rename and select nodes; batch edits.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `get_scene_tree` | Shows the node tree of the open scene, one node per line, indented by depth: "Name (Class) script=... | `node_path`?, `max_depth`? | read |
| `open_scene` | Opens a scene file in the editor and makes it the edited scene. | `path`, `discard_changes`? | read |
| `save_scene` | Saves the open scene (Ctrl+S). | `path`?, `overwrite`? | write |
| `create_scene` | Creates a new scene file with one root node and opens it. | `path`, `root_type`?, `root_name`?, `overwrite`? | write |
| `close_scene` | Closes the open scene tab. | `discard_changes`? | write |
| `add_node` | Adds a node to the open scene (undoable). | `type`, `parent_path`?, `name`?, `properties`?, `index`? | write |
| `delete_nodes` | Deletes nodes and everything under them from the open scene (undoable with Ctrl+Z). | `node_paths` | write, destructive |
| `duplicate_node` | Duplicates a node with its children, scripts, groups and signal connections (Ctrl+D). | `node_path`, `new_name`? | write |
| `move_node` | Moves a node under another parent and/or to another position among its siblings (drag and drop in the Scene dock). | `node_path`, `new_parent_path`?, `index`?, `keep_global_transform`? | write |
| `rename_node` | Renames a node. | `node_path`, `new_name` | write |
| `select_nodes` | Selects nodes in the editor and shows the last one in the Inspector, so the person sees what you are working on. | `node_paths` | read |
| `batch_edit` | Runs several scene operations in one call, in order, to save round trips. | `operations`, `stop_on_error`? | write |

## inspector

Read and change node properties (position, texture, collision shape...) and groups, with undo.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `get_properties` | Lists the Inspector properties of a node as "name: Type = value". | `node_path`, `filter`?, `names`?, `include_defaults`? | read |
| `set_properties` | Changes Inspector properties of a node as one undoable step. | `node_path`, `properties` | write |
| `reset_properties` | Sets properties back to their default values (the Inspector's revert arrow). | `node_path`, `names` | write |
| `set_groups` | Adds a node to groups or removes it. | `node_path`, `add`?, `remove`? | write |

## script

Create, read, edit, check and attach GDScript and C# scripts. Every change is checked by Godot's parser.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `create_script` | Creates a GDScript (.gd) or C# (.cs) file, checks it with Godot's parser and can attach it to a node. | `path`, `content`?, `base_type`?, `attach_to`?, `overwrite`? | write |
| `read_script` | Reads a script with line numbers (number, tab, line). | `path`, `start_line`?, `end_line`? | read |
| `edit_script` | Changes a script and checks it with Godot's parser. | `path`, `old_text`?, `new_text`?, `replace_all`?, `edits`?, `start_line`?, `end_line`?, `content`?, `revert_on_error`? | write |
| `validate_script` | Checks a GDScript file with Godot's parser and returns the problems with line numbers. | `path` | read |
| `attach_script` | Attaches a script file to a node (undoable). | `node_path`, `script_path` | write |

## project

Project settings, input map (keys and buttons for actions), autoloads (global singletons) and editor plugins.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `get_project_settings` | Reads project settings. | `prefix`?, `names`? | read |
| `set_project_settings` | Changes project settings and saves project.godot. | `settings` | write |
| `get_input_map` | Lists the input actions of the project (Project Settings > Input Map) with their keys and buttons. | `include_builtin`? | read |
| `set_input_action` | Creates an input action or replaces its events. | `name`, `events`, `deadzone`? | write |
| `remove_input_action` | Removes an input action from the project. | `name` | write, destructive |
| `list_autoloads` | Lists autoloads: scripts or scenes loaded at game start and reachable from everywhere by name (global singletons like GameState). | none | read |
| `add_autoload` | Registers a script or scene as an autoload (global singleton), for example GameState for score and lives. | `name`, `path` | write |
| `remove_autoload` | Removes an autoload. | `name` | write |
| `list_plugins` | Lists the editor plugins in res://addons and whether they are enabled. | none | read |
| `set_plugin_enabled` | Turns an editor plugin on or off (Project Settings > Plugins). | `folder`, `enabled` | write |

## signals

List, connect and disconnect signals between nodes (button pressed, body entered, timer timeout...).

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `list_signals` | Lists the signals of a node with their arguments, and where each one is connected (Node dock > Signals). | `node_path`, `only_connected`? | read |
| `connect_signal` | Connects a signal of one node to a method of another, saved with the scene (undoable). | `from_node`, `signal`, `to_node`, `method`?, `create_method`?, `binds`?, `deferred`?, `one_shot`? | write |
| `disconnect_signal` | Removes a signal connection (undoable). | `from_node`, `signal`, `method`, `to_node`? | write |

## resources

Create and edit resources: materials, collision shapes, gradients, themes, label settings and .tres files.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `create_resource` | Creates a resource such as StandardMaterial3D, CircleShape2D, Gradient, Theme or LabelSettings, sets its properties, and saves it to a .tres file and/or assigns it to a node property. | `type`, `properties`?, `path`?, `overwrite`?, `assign_to`? | write |
| `get_resource_properties` | Lists the properties of a resource file, or of a resource inside a node property. | `path`?, `node_path`?, `property`?, `include_defaults`? | read |
| `set_resource_properties` | Changes properties of a resource file (saved right away) or of a resource inside a node property (saved with the scene). | `path`?, `node_path`?, `property`?, `properties` | write |

## filesystem

List, read, write, search, move (with reference updates) and delete project files; dependencies; import options and reimport.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `list_files` | Lists project files with their resource type, like the FileSystem dock. | `path`?, `filter`?, `recursive`?, `limit`?, `offset`? | read |
| `read_file` | Reads a text file of the project (.tscn, .tres, .json, .cfg, .gdshader...). | `path` | read |
| `write_file` | Writes a text file in the project (data like .json or .cfg, shaders, docs) and tells the editor about it. | `path`, `content` | write |
| `search_project` | Searches the text of scripts, scenes and other text files. | `query`, `regex`?, `file_filter`?, `limit`? | read |
| `move_file` | Moves or renames a file or folder and updates every reference to it in scenes, resources and scripts. | `from`, `to` | write |
| `delete_file` | Moves a file or folder to the operating system's trash (it can be restored from there). | `path`, `force`? | write, destructive |
| `create_folder` | Creates a folder in the project (and missing parent folders). | `path` | write |
| `get_dependencies` | Shows which files a resource uses, and which files use it. | `path` | read |
| `reimport_files` | Imports new asset files (images, sounds, 3D models), also in folders the editor has not scanned yet, and re-imports changed ones. | `paths` | write |
| `get_import_options` | Shows how an asset is imported (the Import dock): texture compression and mipmaps, sound looping, 3D model scale and materials... | `path` | read |
| `set_import_options` | Changes import options of an asset and reimports it, like the Import dock's Reimport button. | `path`, `options` | write |

## viewport

Switch the editor between 2D, 3D and Script, and render the scene from any angle.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `set_main_screen` | Switches the editor's main screen (the tabs at the top): 2D, 3D, Script, Game or AssetLib. | `screen` | read |
| `render_view` | Renders the open scene, framed around a node, from any angle, without moving the person's editor camera. | `node_path`?, `view`?, `yaw_degrees`?, `pitch_degrees`?, `zoom`?, `width`?, `height`?, `format`? | read |

## play

Run and stop the game, pause it, step frame by frame, change its speed, and wait until something happens.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `run_game` | Starts the game from the editor (like F5) and waits until the AI connection inside the game is ready. | `scene`?, `restart`?, `wait_seconds`? | write |
| `stop_game` | Stops the running game (like F8). | none | write |
| `get_game_state` | Current scene, paused or not, time scale, FPS, seconds running and viewport size of the running game. | none | read |
| `pause_game` | Pauses or resumes the game (SceneTree.paused). | `paused` | write |
| `step_frames` | Runs the game for exactly this many physics frames (60 per second by default), then pauses it. | `count` | write |
| `set_time_scale` | Changes the game speed (Engine.time_scale): 0.25 for slow motion, 2 for double speed, 1 for normal. | `time_scale` | write |
| `wait_until` | Waits until a GDScript expression becomes true in the running game, checked every frame. | `condition`, `timeout_seconds`? | read |
| `wait_game` | Lets the game run for some seconds or frames before the next step, for example to let an animation finish. | `seconds`?, `frames`? | read |

## input

Play the game like a person: press and hold keys, actions and gamepad buttons, click, drag, type, timed sequences.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `press_input` | Presses an input like a player: a short tap, or held for hold_seconds (movement, charging a jump...). | `input`, `hold_seconds`? | write |
| `input_sequence` | Plays several inputs in order with exact timing inside the game, for combos and movement patterns. | `steps` | write |
| `mouse_click` | Moves the mouse to a position in the game and clicks. | `position`, `button`?, `double`? | write |
| `mouse_drag` | Presses the left mouse button at from, moves smoothly to to, and releases (drag and drop, aiming, drawing). | `from`, `to`, `seconds`? | write |
| `type_text` | Types text into the focused text field of the game, one key at a time. | `text` | write |
| `click_ui_element` | Clicks a UI control in the running game by its node path or its exact visible text (case-insensitive), for example {"text": "Start Game"}. | `node_path`?, `text`? | write |

## game_inspect

Look inside the running game: screenshots, frame series, live node tree, live values, method calls, GDScript, UI controls.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `take_game_screenshot` | Takes a picture of the running game as the player sees it. | `max_size`?, `format`? | read |
| `capture_frames` | Takes several screenshots of the running game over time, to see movement and animation (2 to 12 frames). | `count`?, `interval_seconds`?, `max_size`? | read |
| `get_game_tree` | Shows the nodes of the running game right now, with positions, including nodes created by scripts (bullets, enemies). | `node_path`?, `max_depth`? | read |
| `get_game_properties` | Reads property values of a node in the running game. | `node_path`, `names`?, `filter`? | read |
| `set_game_properties` | Changes properties of a node in the running game, for testing (teleport the player, give health, open a door). | `node_path`, `properties` | write |
| `call_game_method` | Calls a method on a node of the running game, for example {"node_path": "Player", "method": "take_damage", "arguments": [10]}. | `node_path`, `method`, `arguments`? | write |
| `execute_game_script` | Runs GDScript inside the running game; the code becomes the body of `func run():`. | `code`, `timeout_seconds`? | write |
| `list_ui_elements` | Lists the visible UI controls of the running game with their text, screen rectangle and disabled state. | `include_hidden`? | read |

## debug

The running game's printed output and errors with stack traces, and performance numbers.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `get_game_logs` | Reads what the running game printed and its errors with file, line and stack trace. | `levels`?, `search`?, `from_id`?, `limit`? | read |
| `get_performance` | FPS, frame and physics time, node and object counts (orphan nodes hint at leaks), draw calls and memory of the running game. | none | read |

## animation

AnimationPlayer animations (tracks and keys for any property, sprite frames, 3D transforms, method calls, sounds), pose preview, and AnimationTree state machines.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `list_animations` | Lists the AnimationPlayer nodes of the open scene with their animations (length, loop, track count), and the AnimationTree nodes. | `node_path`? | read |
| `get_animation` | Shows an animation's tracks and keys (time: value), its length and loop mode. | `node_path`, `animation` | read |
| `create_animation` | Creates an animation in an AnimationPlayer, with its tracks and keys in the same call. | `node_path`, `animation`, `length`?, `loop_mode`?, `step`?, `tracks`?, `autoplay`?, `overwrite`? | write |
| `edit_animation` | Changes an animation: length, loop mode, adds or extends tracks (keys at an existing time are replaced), removes tracks or single keys. | `node_path`, `animation`, `length`?, `loop_mode`?, `step`?, `tracks`?, `remove_tracks`?, `remove_keys`? | write |
| `delete_animation` | Deletes an animation from its AnimationPlayer (undoable). | `node_path`, `animation` | write, destructive |
| `preview_animation` | Shows the pose of an animation at a given time in the editor, like dragging the Animation panel's time cursor, and returns the animated values at that moment. | `node_path`, `animation`, `time`? | read |
| `setup_animation_state_machine` | Builds the state machine of an AnimationTree: states that play animations and transitions between them. | `node_path`, `animation_player`?, `states`?, `transitions`?, `start_state`?, `keep_existing`? | write |
| `get_animation_tree` | Describes an AnimationTree: its states and transitions (state machine) or nodes (blend tree), and every parameter with its value (conditions, blend positions...). | `node_path` | read |

## tilemap

TileSets from tile sheets (with collision), placing and erasing tiles, terrain painting, and reading a level as a text grid.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `get_tilemap_info` | Describes the TileSet of a TileMapLayer (or a TileSet file): tile size, atlas sources with their tile coordinates, terrain sets and physics layers; and how many cells the layer uses. | `node_path`?, `tileset_path`? | read |
| `create_tileset` | Makes a TileSet from a tile sheet image: every grid cell with visible pixels becomes a tile (atlas source 0). | `texture`, `tile_size`?, `margins`?, `separation`?, `collision`?, `skip_empty`?, `path`?, `overwrite`?, `assign_to`? | write |
| `set_tiles` | Places and erases tiles on a TileMapLayer, in one undo step. | `node_path`, `cells`?, `rectangles`?, `erase`? | write |
| `paint_terrain` | Paints cells with a terrain of the TileSet; Godot chooses the matching edge and corner tiles, like the Terrains brush. | `node_path`, `cells`?, `rectangle`?, `terrain_set`?, `terrain`?, `mode`? | write |
| `get_tiles` | Shows the cells of a TileMapLayer as a text grid with a legend (one character per different tile, '.' empty), or as a list for large areas. | `node_path`, `rectangle`?, `as_list`? | read |

## ui

Menus and HUDs: build a tree of Control nodes in one step, anchor presets, theme overrides (colors, fonts, styles), and a layout check.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `get_ui_layout` | Lists the Control nodes with their on-screen rectangle, anchors or container size flags, minimum size and text, and points out problems (zero size, off screen, text wider than its control). | `node_path`? | read |
| `set_layout_preset` | Applies an anchor preset to Controls, like the editor's Layout menu: full_rect fills the parent, center centers, top_wide makes a top bar... | `node_paths`, `preset`, `resize_mode`?, `margin`? | write |
| `set_theme_overrides` | Changes how one Control looks (font color and size, margins, panel style...) without a Theme. | `node_path`, `colors`?, `constants`?, `font_sizes`?, `fonts`?, `styles`?, `icons`? | write |
| `build_ui` | Creates a whole tree of nodes in one undo step: a menu, a HUD, a dialog. | `parent_path`?, `nodes` | write |

## 3d

Primitive meshes with materials and collision, sky and sun presets, collision for imported models, ready-made particle effects, baking navigation, camera presets, GridMap levels, measuring sizes (also 2D), aiming cameras and lights.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `add_mesh` | Adds a primitive 3D mesh (box, sphere, capsule, cylinder, plane, prism, torus, quad) with a color or material, optionally inside a physics body with a matching collision shape, in one undo step. | `parent_path`?, `shape`?, `name`?, `size`?, `color`?, `material`?, `mesh_properties`?, `position`?, `rotation_degrees`?, `scale`?, `body`? | write |
| `setup_environment` | Gives a 3D scene a sky, ambient light, tone mapping and a sun (DirectionalLight3D with shadows) from a preset: day, sunset, night or overcast. | `preset`?, `sun`?, `shadows`?, `sun_rotation_degrees`?, `fog`?, `glow`?, `ambient_occlusion`?, `environment_properties`? | write |
| `generate_collision` | Creates collision shapes from every mesh under a node (an imported model, a level), inside a new physics body child, so players can stand on it or bump into it. | `node_path`, `shape`?, `body`?, `name`? | write |
| `get_bounds` | The space a node and its children take, in global coordinates: a box in meters for 3D (min, max, size, center, bottom_center), a rectangle in pixels for 2D (sprites, controls, collision shapes, tiles). | `node_path`? | read |
| `look_at` | Turns a 3D node (camera, light, character...) so its front (-Z) faces a point or another node, optionally moving it first. | `node_path`, `target`?, `target_node`?, `position`? | write |
| `add_particles` | Adds a ready-made particle effect (fire, smoke, sparks, rain, snow, dust, explosion) as GPUParticles3D or GPUParticles2D, with its material, in one undo step. | `effect`?, `parent_path`?, `dimension`?, `name`?, `position`?, `color`?, `amount`?, `lifetime`?, `one_shot`?, `emitting`? | write |
| `bake_navigation` | Bakes the walkable area of a NavigationRegion3D (from the meshes and collision under it) or NavigationRegion2D (from an "outline" you give, or tile maps and collision polygons under it), so characters can find paths. | `node_path`, `agent_radius`?, `agent_height`?, `cell_size`?, `outline`? | write |
| `setup_camera` | Adds a camera with a ready-made behavior under a node, and makes it the current camera, in one undo step. | `parent_path`?, `preset`?, `name`?, `zoom`?, `smoothing`?, `limits`?, `distance`?, `height`?, `fov`? | write |
| `add_gridmap` | Adds a GridMap (3D blocks on a grid) with a MeshLibrary made from colored primitive meshes, and fills cells in one undo step. | `parent_path`?, `name`?, `cell_size`?, `position`?, `items`?, `fills`?, `cells`? | write |

## shader

Write .gdshader files (with compile errors), read their uniforms, set ShaderMaterial values.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `write_shader` | Creates or replaces a .gdshader file (Godot shading language, close to GLSL), reports compile errors when the editor has a renderer, and can put it on a node in a new ShaderMaterial. | `path`, `code`?, `template`?, `assign_to`? | write |
| `get_shader_info` | Shows a shader's type and uniforms (type, hints, default), and for a ShaderMaterial the values it sets. | `node_path`?, `property`?, `path`? | read |
| `set_shader_parameters` | Sets uniform values of a ShaderMaterial (on a node or in a file). | `node_path`?, `property`?, `path`?, `parameters` | write |

## audio

Audio buses and effects (Music, SFX, reverb...) and sound file details.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `get_audio_buses` | Lists the audio buses (Master, Music, SFX...) with volume, mute, solo, send and effects. | none | read |
| `edit_audio_buses` | Adds, removes and changes audio buses and their effects, in order, then saves the bus layout file. | `operations` | write |
| `get_audio_file_info` | Length, format, loop settings and import options of a sound file (.ogg, .wav, .mp3). | `path` | read |

## export

Export presets, export template check, and building the finished game for Windows, Linux, macOS, Web, Android.

| Tool | What it does | Arguments | Access |
|---|---|---|---|
| `list_export_presets` | Lists the export presets (platform, output path) and checks that the export templates for this Godot version are installed. | none | read |
| `add_export_preset` | Adds an export preset for a platform with default options. | `platform`, `name`?, `export_path`?, `runnable`? | write |
| `export_project` | Builds the game with an export preset, in a separate headless Godot process, and reports the result. | `preset`, `mode`?, `output_path`?, `timeout_seconds`? | write |
