<div align="center">

# <img src="docs/images/logo.png" alt="Godot Wingman logo: a W with two wings" width="38" align="top"> Godot Wingman

**どの AI アシスタントでも、人が操作するように Godot エディタを使えるようにする、お使いのパソコン上で動く MCP サーバーです。** エディタを見ることができ、シーンを組み立て、インスペクターからプロパティを変更し、スクリプトを書いて確認し、実際のキー入力でゲームを操作し、エラーを読んで修正できます。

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

> **非公式のプロジェクトです。** Godot Wingman はコミュニティのプロジェクトです。Godot Foundation や Godot Engine プロジェクトとは関係がありません。「Godot」は Godot Foundation の商標です。

> **ステータス：初期開発中（0.x）。** 安定して、実際のユーザーによるテストを経るまで 1.0 は出しません。

## 基本情報

| | |
|---|---|
| 種類 | ローカルの MCP サーバー（stdio）と Godot エディタ用アドオン |
| 対応環境 | Windows、macOS、Linux 上の Godot 4.5 以降 |
| ゲームの言語 | GDScript、C#、GDExtension のクラス（Rust、C++） |
| 自動で設定される AI アプリ | Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent。VS Code の GitHub Copilot はプロジェクトごとに設定します。stdio サーバーを起動できる MCP クライアントなら他のものも使えます |
| ツール | 20 グループに 130 個、最初は 5 グループが有効：[docs/TOOLS.md](docs/TOOLS.md) |
| 向いている用途 | シーンやスクリプトの作成、ゲームの実行とテスト、エラーの発見と修正 |
| 向いていない用途 | Godot 4.4 以前、またはブラウザだけで動く AI チャット |
| 価格 | 無料、アカウント不要 |

<p align="center">
  <a href="https://wingman.albis.dev"><b>Website</b></a> ·
  <a href="https://store.godotengine.org/asset/albis0/godot-wingman/"><b>Asset Store</b></a> ·
  <a href="#クイックインストール"><b>Quick start</b></a> ·
  <a href="docs/INSTALL.md"><b>Installation guide</b></a> ·
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

<p align="center">
  <img src="docs/images/editor.png" alt="The Godot editor with the Godot Wingman panel in the right dock: a chat with Claude Code and the change it made" width="880">
</p>

<p align="center">
  <sub>匿名の利用回数（どのツールが何回実行され、どんな種類のエラーが出たか）は、Godot で一度「はい」と答えた場合にだけ送信されます。プロジェクト、ファイル、プロンプト、IP アドレスは決して送信されません。 <a href="docs/TELEMETRY.md">送信内容の詳細</a></sub>
</p>

## クイックインストール

コマンド 1 つです。Windows（PowerShell）：

```powershell
irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
```

macOS と Linux：

```sh
curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
```

最新版をダウンロードして検証し、見つかった AI アプリに追加します。その後 AI アプリを再起動し、例えばこう頼みます：*「C:/games/my-game の Godot プロジェクトを開いて、メインシーンを見せて」*

詳細は [英語版 README](README.md) と [インストールガイド](docs/INSTALL.md) を参照してください。

<p align="center">
  <img src="docs/images/gameplay.gif" alt="A game played through Godot Wingman: the player crosses a town square, talks to a merchant and fells trees in a forest" width="640">
</p>

## 要点

- 変更は開いているエディタで行われ、Godot の元に戻す履歴に記録されるので、Ctrl+Z で元に戻せます。
- AI はエディタ、2D/3D ビュー、実行中のゲームを見ることができます。
- 実際の入力でゲームを操作します：キーを押し続ける、タイミングを合わせる、1 フレームずつ進める、「〇〇になるまで待つ」。
- インストールされている Godot のバージョンに付属するドキュメントと、GDExtension のクラスを読みます。
- インスペクターの隣のタブにある Godot Wingman パネルには、AI が行ったすべての変更が一覧で表示されます。スクリプト、シーン、リソース、設定を、選んだ手順より前の状態に戻すことができます。
- ゲームのセーブのようなチェックポイント：変更がある間は 10 分ごと、さらにゲームを実行する前にも自動で保存され、あなたや AI が名前を付けて保存することもできます（「ボス戦が動く」など）。Godot を閉じた後でも、パネルからどれにでも戻れます。戻る前に現在の状態も保存されます。画像、音声、モデルは含まれません。
- AI の変更は 1 件ごとにパネルのチャットに 1 行で表示されます。クリックすると変更前と変更後のコード、またはシーンのノードが表示され、その変更の前に戻せます。
- Ctrl+Z を押したとき、手作業で何かを変更したとき、またはパネルから戻したときは、AI は次の手順でそれを知らされます。そのため、もう存在しない状態の上で作業を続けることはありません。
- 同じエディタで動く AI（例：Claude Code と Cursor）は、次に何を変更するかを互いに伝えられます。パネルの My apps タブでは、1 つの AI またはすべての AI と話し、ファイル、ノード、スクリーンショットを添付し、書式付きの返答を読めます。そこで話を聞くよう頼んだ AI には、メッセージがすぐに届きます。
- **Wingman AI**：パネルに組み込まれた AI で、別の AI アプリは必要ありません。[OpenCode](https://opencode.ai)（オープンソース）上で動き、アカウント不要の無料モデルから始まります。自分の API キーも使えます。OpenCode がコンピュータにない場合は、ボタンを押すとパネルがダウンロードします。
- ツールはグループごとにまとめられています（20 グループ、130 ツール：シーン、インスペクター、スクリプト、アニメーション、タイルマップ、UI、3D、シェーダー、オーディオ、エクスポート、ゲームの実行…）。AI は必要なグループだけを有効にします。

## 権限モード

| モード | AI にできること |
|---|---|
| `full`（既定） | 有効なすべてのツールを使えます。 |
| `confirm` | 自由に見ることができます。変更のたびに、Godot が AI のしようとしていることを表示します（GDScript の場合はコード全体）。「許可」か「拒否」を選びます。 |
| `read-only` | 見るだけです。ファイルを変更するツール、GDScript を実行するツール、ゲームを起動するツール、入力を送るツールは非表示になります。 |

モードは、AI クライアントに Godot Wingman を追加するとき（`--mode`）に設定するか、Godot の Godot Wingman パネルで選べます。パネルでは接続中の AI ごとにモードを選べます。たとえば計画役の AI は読み取り専用、コードを書く AI はフルアクセスにできます。2 つが異なる場合は、より厳しい方が適用されます。確認ウィンドウでは、そのセッションの終わりまで 1 つのツールを許可することもできます。そのため、似た変更が続いても毎回確認されることはありません。

## 対応言語

- **GDScript**：完全に対応しています。
- **C#**：プロジェクトが Godot の .NET 版で開かれている場合、AI は C# スクリプトを書いたり編集したりできます。
- **GDExtension（Rust、C++）**：AI は拡張機能が追加したクラスを、そのプロパティ、メソッド、シグナルとともに見ることができます。

主なエンドツーエンドのテストは GDScript のプロジェクトで行います。毎晩と各リリースの前には、別途 C# のプロジェクト（Godot .NET 4.7.2：C# スクリプトを書き、`dotnet build` でビルドし、ノードにアタッチして、ゲームで実行）と、godot-rust で Rust で書かれた GDExtension（クラスを文書化し、シーンに追加し、編集し、ゲームから呼び出す）もテストします。

## プライバシー

Godot Wingman はお使いのパソコン上で動作します。アカウントもクラウドもありません。送信される可能性があるのは**匿名の利用回数だけで、Godot で一度「はい」と答えた場合に限られます**。どのツールが何回実行され、どんな種類のエラーが出たかであり、プロジェクト、ファイル、プロンプトは送信されません。[送信内容の詳細](docs/TELEMETRY.md)。

新しいバージョンをお知らせするため、Godot Wingman のリリース一覧を GitHub から 1 日に最大 1 回ダウンロードします。ブラウザでリリースページを開くのと同じようなもので、何も送信されません。`--no-update-check` で無効にできます。新バージョンが出ると、AI がお知らせし、同意すればインストールします。または `godot-wingman update` を実行することもできます。プロジェクトのアドオンがプログラムより古い場合は、AI が開いているシーンとスクリプトを保存し、アドオンを更新して Godot を再起動し、再び接続します。

AI クライアントは別の話です。AI が Godot Wingman を通じて読み取るすべてのもの（コード、シーン、スクリーンショット、エラー）は、お使いの AI モデルに、そのプロバイダーの規約に従って送られます。すべてをお使いのパソコン内に留めるには、モデルもお使いのパソコン上で動かす必要があります。

Godot 4.5 以降が必要です。すべての変更は Godot 4.5.2、4.6.3、4.7.2、4.8 でテストしています。

## ライセンス

[GNU AGPL-3.0](LICENSE)。Godot Wingman を使用、調査、変更、共有できます。変更したバージョンを配布する場合、またはネットワーク経由で他の人に提供する場合は、同じライセンスでそのソースコードを公開しなければなりません。

**Godot Wingman で作ったゲームは、このライセンスの影響を受けません。** アドオンはエディタ用のツールで、エクスポートしたゲームには含まれません。そのため、ゲームは好きなライセンスで、自由に販売できます。

- **AI が私のために書いたコードも AGPL になりますか？** いいえ。AGPL が対象とするのは Godot Wingman 自体のファイル（サーバーと `addons/godot_wingman` フォルダー）だけです。プロジェクトであなたや AI が作ったものは、あなたのものです。
- **会社で使ってもいいですか？** はい。Godot Wingman を使っても、何かを共有する義務はありません。
- **いつソースコードを共有する必要がありますか？** Godot Wingman 自体を（変更の有無にかかわらず）他人に渡すとき、または変更したバージョンをネットワーク越しに他人に使わせるときだけです。その場合は、そのバージョンのソースを AGPL-3.0 で共有します。

これは要約であり、法的助言ではありません。有効なのは[ライセンス本文](LICENSE)です。
