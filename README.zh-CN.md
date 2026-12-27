<div align="center">

# <img src="docs/images/logo.png" alt="Godot Wingman logo: a W with two wings" width="38" align="top"> Godot Wingman

**一个在你电脑上运行的 MCP 服务器，让任何 AI 助手都能像人一样使用 Godot 编辑器。** 它可以查看编辑器、搭建场景、在检查器中修改属性、编写并检查脚本、用真实的按键输入来玩游戏，并读取错误信息后进行修复。

<p>
  <a href="https://github.com/Godot-Wingman/godot-wingman/releases"><picture><source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/release-light.svg"><img alt="Latest release" src="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/release.svg"></picture></a>&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://github.com/Godot-Wingman/godot-wingman/actions/workflows/ci.yml"><picture><source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/tests-light.svg"><img alt="Tests" src="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/tests.svg"></picture></a>&nbsp;&nbsp;&nbsp;&nbsp;
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/badges/godot-light.svg"><img alt="Godot 4.5 and newer" src="docs/images/badges/godot.svg"></picture>&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="LICENSE"><picture><source media="(prefers-color-scheme: light)" srcset="docs/images/badges/license-light.svg"><img alt="License: AGPL-3.0" src="docs/images/badges/license.svg"></picture></a>
</p>

<p align="center"><sub>
  <a href="README.md">English</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.ru.md">Русский</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a>
</sub></p>

</div>

> **非官方项目。** Godot Wingman 是社区项目。它与 Godot Foundation 或 Godot Engine 项目没有任何关联。“Godot”是 Godot Foundation 的商标。

> **状态：早期开发（0.x）。** 在项目稳定并经过真实用户测试之前，不会发布 1.0 版本。

## 基本信息

| | |
|---|---|
| 类型 | 本地 MCP 服务器（stdio）和 Godot 编辑器插件 |
| 适用环境 | Windows、macOS 和 Linux 上的 Godot 4.5 及更新版本 |
| 游戏语言 | GDScript、C#、GDExtension 中的类（Rust、C++） |
| 自动配置的 AI 应用 | Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent。VS Code 中的 GitHub Copilot 需按项目配置。其他能启动 stdio 服务器的 MCP 客户端也可以使用 |
| 工具 | 20 组共 130 个工具，初始启用 5 组：[docs/TOOLS.md](docs/TOOLS.md) |
| 适合 | 创建场景和脚本、运行并测试游戏、查找并修复错误 |
| 不适合 | Godot 4.4 及更早版本，或只能在浏览器中运行的 AI 聊天 |
| 价格 | 免费，无需账号 |

<p align="center">
  <a href="https://wingman.albis.dev"><b>Website</b></a> ·
  <a href="https://store.godotengine.org/asset/albis0/godot-wingman/"><b>Asset Store</b></a> ·
  <a href="#快速安装"><b>Quick start</b></a> ·
  <a href="docs/INSTALL.md"><b>Installation guide</b></a> ·
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

<p align="center">
  <img src="docs/images/editor.png" alt="The Godot editor with the Godot Wingman panel in the right dock: a chat with Claude Code and the change it made" width="880">
</p>

<p align="center">
  <sub>匿名使用次数（哪些工具运行了、运行了多少次、出现了哪类错误）仅在你在 Godot 中一次性选择“是”后才会发送。绝不发送你的项目、文件、提示词或 IP 地址。 <a href="docs/TELEMETRY.md">具体发送哪些内容</a></sub>
</p>

## 快速安装

只需一条命令。Windows（PowerShell）：

```powershell
irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
```

macOS 和 Linux：

```sh
curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
```

它会下载最新版本，进行校验，并添加到找到的 AI 应用中。然后重启你的 AI 应用，例如这样说：*"打开 C:/games/my-game 里的 Godot 项目，给我看主场景。"*

更多详情请参阅 [英文 README](README.md) 和 [安装指南](docs/INSTALL.md)。

<p align="center">
  <img src="docs/images/gameplay.gif" alt="A game played through Godot Wingman: the player crosses a town square, talks to a merchant and fells trees in a forest" width="640">
</p>

## 简要说明

- 更改在打开的编辑器中进行，并记录在 Godot 的撤销历史中，可以用 Ctrl+Z 撤销。
- AI 可以看到编辑器、2D/3D 视图和正在运行的游戏。
- AI 通过真实输入来玩游戏：按住按键、计时、逐帧推进，以及“等到某个条件成立”。
- 它会读取已安装的 Godot 版本自带的文档，以及 GDExtension 的类。
- 位于检查器旁边标签页的 Godot Wingman 面板会列出 AI 做出的每一项更改，并可以把脚本、场景、资源和设置恢复到你所选步骤之前的状态。
- 检查点，就像游戏存档：只要有内容变化，每 10 分钟以及每次运行游戏之前都会自动保存一个，你或 AI 也可以保存一个带名称的（例如“Boss 战能用了”）。即使关闭过 Godot，也能在面板中回到任意一个。回退前会先保存当前状态。图片、声音和模型不包含在内。
- AI 的每次更改在面板的聊天中显示为一行。点击即可查看旧代码和新代码，或场景中的节点，并可以回到该更改之前。
- 当你按下 Ctrl+Z、手动修改内容或在面板中回退时，AI 会在下一步得知这一情况，不会继续在已经不存在的状态上工作。
- 在同一编辑器中工作的 AI（例如 Claude Code 和 Cursor）可以互相告知它们将要做的修改。在面板的 My apps 标签页中，你可以与一个或所有 AI 对话，附加文件、节点和截图，并阅读带格式的回复。你请它在那里听你说话的 AI 会立即收到你的消息。
- **Wingman AI**：内置在面板里的 AI，不需要另装 AI 应用。它基于 [OpenCode](https://opencode.ai)（开源）运行，默认使用无需账号的免费模型，也可以使用你自己的 API 密钥。如果电脑上没有 OpenCode，按下按钮后面板会下载它。
- 工具按组划分（20 组共 130 个工具：场景、检查器、脚本、动画、瓦片地图、界面、3D、着色器、音频、导出、运行游戏……）。AI 只开启它需要的工具组。

## 权限模式

| 模式 | AI 可以做什么 |
|---|---|
| `full`（默认） | 使用所有已开启的工具。 |
| `confirm` | 可以自由查看。每次修改前，Godot 都会显示 AI 想做什么（如果是 GDScript，则显示完整代码），由你点击“允许”或“拒绝”。 |
| `read-only` | 只能查看。会修改文件、运行 GDScript、启动游戏或发送输入的工具会被隐藏。 |

你可以在把 Godot Wingman 添加到 AI 客户端时设置模式（`--mode`），也可以在 Godot 的 Godot Wingman 面板中选择。面板里每个已连接的 AI 都有自己的模式，例如负责规划的 AI 设为只读，负责写代码的 AI 设为完全访问。两者不一致时，以更严格的那个为准。在确认窗口中，你还可以把某个工具放行到本次会话结束，这样一连串类似的修改就不会每次都询问。

## 语言

- **GDScript**：完整支持。
- **C#**：当项目使用 Godot 的 .NET 版本打开时，AI 可以编写和编辑 C# 脚本。
- **GDExtension（Rust、C++）**：AI 可以看到你的扩展添加的类，以及它们的属性、方法和信号。

主要的端到端测试使用 GDScript 项目。每晚以及每次发布前，还会分别测试一个 C# 项目（Godot .NET 4.7.2：编写 C# 脚本，使用 `dotnet build` 编译，挂载到节点上，并在游戏中运行），以及一个用 godot-rust 在 Rust 中编写的 GDExtension（记录其类、添加到场景中、编辑，并在游戏中调用）。

## 隐私

Godot Wingman 在你的电脑上运行：没有账户，没有云端。它唯一可能发送的是**匿名使用次数，并且仅在你在 Godot 中一次性选择“是”之后**：哪些工具运行了、运行了多少次、出现了哪类错误，绝不发送你的项目、文件或提示词。[具体发送的内容](docs/TELEMETRY.md)。

为了通知新版本，它每天最多一次从 GitHub 下载 Godot Wingman 版本列表。这类似于在浏览器中打开版本页面，不会发送任何内容。可以用 `--no-update-check` 关闭。发布新版本时，AI 会告诉你，如果你同意，它会安装；你也可以运行 `godot-wingman update`。如果项目里的插件比程序旧，AI 会保存已打开的场景和脚本，更新插件，重启 Godot 并重新连接。

AI 客户端则是另外一回事：AI 通过 Godot Wingman 读取的所有内容（代码、场景、截图、错误信息），都会按照该服务提供方的规则发送给你所使用的 AI 模型。要让所有内容都留在你的电脑上，模型也必须在你自己的电脑上运行。

需要 Godot 4.5 或更高版本。每项更改都会在 Godot 4.5.2、4.6.3、4.7.2 和 4.8 上测试。

## 许可证

[GNU AGPL-3.0](LICENSE)。你可以使用、研究、修改和分享 Godot Wingman。如果你分发修改后的版本，或通过网络向他人提供，就必须以相同的许可证公开其源代码。

**用 Godot Wingman 制作的游戏不受此许可证影响。** 插件（addon）只在编辑器中运行，不会包含在导出的游戏中；你的游戏可以使用任何许可证，也可以自由出售。

- **AI 为我写的代码是 AGPL 的吗？** 不是。AGPL 只涵盖 Godot Wingman 自身的文件（服务器和 `addons/godot_wingman` 文件夹）。你和 AI 在项目中创建的内容归你所有。
- **我可以在公司里使用吗？** 可以。使用 Godot Wingman 不会强制你分享任何东西。
- **什么时候需要公开源代码？** 只有当你把 Godot Wingman 本身（无论是否修改）交给别人，或者通过网络让别人使用修改后的版本时。

这只是摘要，不是法律建议；以[许可证全文](LICENSE)为准。
