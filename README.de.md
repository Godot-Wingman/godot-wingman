<div align="center">

# <img src="docs/images/logo.png" alt="Godot Wingman logo: a W with two wings" width="38" align="top"> Godot Wingman

**Ein lokaler MCP-Server, mit dem jeder KI-Assistent den Godot-Editor so benutzen kann, wie ein Mensch es tut.** Er kann den Editor sehen, Szenen aufbauen, Eigenschaften im Inspector ändern, Skripte schreiben und prüfen, das Spiel mit echten Eingaben spielen und Fehler lesen und beheben.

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

> **Inoffiziell.** Godot Wingman ist ein Community-Projekt. Es steht in keiner Verbindung zur Godot Foundation oder zum Godot-Engine-Projekt und wird von ihnen nicht unterstützt. „Godot“ ist eine Marke der Godot Foundation.

> **Status: frühe Entwicklung (0.x).** Vor Version 1.0 muss das Projekt stabil werden und von echten Nutzern gut getestet sein.

## Fakten

| | |
|---|---|
| Art | Lokaler MCP-Server (stdio) und ein Addon für den Godot-Editor |
| Läuft mit | Godot 4.5 und neuer, unter Windows, macOS und Linux |
| Sprachen im Spiel | GDScript, C#, Klassen aus GDExtensions (Rust, C++) |
| Automatisch eingerichtete KI-Apps | Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent. GitHub Copilot in VS Code pro Projekt. Auch jeder andere MCP-Client, der einen stdio-Server starten kann |
| Werkzeuge | 130 in 20 Gruppen, 5 Gruppen sind am Anfang aktiv: [docs/TOOLS.md](docs/TOOLS.md) |
| Geeignet für | Szenen und Skripte erstellen, das Spiel starten und testen, Fehler finden und beheben |
| Nicht geeignet für | Godot 4.4 und älter, oder KI-Chats, die nur im Browser laufen |
| Preis | Kostenlos, kein Konto nötig |

<p align="center">
  <a href="https://wingman.albis.dev"><b>Website</b></a> ·
  <a href="https://store.godotengine.org/asset/albis0/godot-wingman/"><b>Asset Store</b></a> ·
  <a href="#schnell-installieren"><b>Quick start</b></a> ·
  <a href="docs/INSTALL.md"><b>Installation guide</b></a> ·
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

<p align="center">
  <img src="docs/images/editor.png" alt="The Godot editor with the Godot Wingman panel in the right dock: a chat with Claude Code and the change it made" width="880">
</p>

<p align="center">
  <sub>Anonyme Nutzungszahlen (welche Werkzeuge laufen, wie oft, mit welcher Art von Fehlern) werden nur gesendet, wenn du einmal in Godot Ja sagst. Nie dein Projekt, deine Dateien, Prompts oder deine IP-Adresse. <a href="docs/TELEMETRY.md">Genau, was gesendet wird</a></sub>
</p>

## Schnell installieren

Ein Befehl. Windows (PowerShell):

```powershell
irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
```

macOS und Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
```

Er lädt die neueste Version herunter, prüft sie und fügt sie den gefundenen KI-Apps hinzu. Starte danach deine KI-App neu und schreibe zum Beispiel: *"Öffne mein Godot-Projekt in C:/games/my-game und zeig mir die Hauptszene."*

Details stehen im [englischen README](README.md) und im [Installationsleitfaden](docs/INSTALL.md).

<p align="center">
  <img src="docs/images/gameplay.gif" alt="A game played through Godot Wingman: the player crosses a town square, talks to a merchant and fells trees in a forest" width="640">
</p>

## Kurz gesagt

- Änderungen passieren im geöffneten Editor und landen in Godots Rückgängig-Verlauf. Du kannst sie mit Strg+Z zurücknehmen.
- Die KI sieht den Editor, die 2D/3D-Ansicht und das laufende Spiel.
- Sie spielt das Spiel mit echten Eingaben: Tasten gedrückt halten, Timing, Bild für Bild weiterlaufen lassen und „warten, bis etwas eintritt“.
- Sie liest die Dokumentation der installierten Godot-Version und die Klassen deiner GDExtensions.
- Das Godot-Wingman-Panel, ein Tab neben dem Inspektor, listet jede Änderung der KI auf. Es kann Skripte, Szenen, Ressourcen und Einstellungen auf den Stand vor einem beliebigen Schritt zurücksetzen.
- Checkpoints, wie Spielstände: Alle 10 Minuten wird automatisch gespeichert, solange sich etwas ändert, und vor jedem Start des Spiels, und du oder die KI könnt einen mit Namen speichern („Bosskampf funktioniert“). Im Panel kehrst du zu jedem davon zurück, auch nachdem Godot geschlossen war. Vorher wird der aktuelle Stand gespeichert. Bilder, Töne und Modelle sind nicht enthalten.
- Jede Änderung der KI ist eine Zeile im Chat des Panels. Ein Klick zeigt den alten und den neuen Code oder die Nodes der Szene, und du kannst zum Stand davor zurückkehren.
- Wenn du Strg+Z drückst, selbst etwas änderst oder im Panel zurückgehst, erfährt die KI das mit ihrem nächsten Schritt. Sie arbeitet dann nicht weiter an einem Zustand, den es nicht mehr gibt.
- KIs, die im selben Editor arbeiten (zum Beispiel Claude Code und Cursor), können einander sagen, was sie ändern wollen. Im Tab „My apps“ des Panels schreibst du einer KI oder allen, hängst Dateien, Nodes und Screenshots an und liest ihre formatierten Antworten. Eine KI, die du bittest, dir dort zuzuhören, bekommt deine Nachrichten sofort.
- **Wingman AI**: eine ins Panel eingebaute KI, für die du keine eigene KI-App brauchst. Sie läuft auf [OpenCode](https://opencode.ai) (Open Source) und startet mit einem kostenlosen Modell ohne Konto; du kannst auch deinen eigenen API-Schlüssel verwenden. Ist OpenCode nicht auf deinem Rechner, lädt das Panel es auf Knopfdruck herunter.
- Die Werkzeuge sind in Gruppen geordnet: 130 Werkzeuge in 20 Gruppen (Szene, Inspector, Skript, Animation, Tilemap, Oberfläche, 3D, Shader, Audio, Export, Spiel spielen ...). Die KI schaltet nur die Gruppen ein, die sie braucht.

## Berechtigungsmodi

| Modus | Was die KI darf |
|---|---|
| `full` (Standard) | Verwendet alle aktivierten Werkzeuge. |
| `confirm` | Die KI darf frei lesen. Vor jeder Änderung zeigt Godot, was die KI tun will (bei GDScript den ganzen Code), und du klickst auf „Erlauben“ oder „Ablehnen“. |
| `read-only` | Die KI darf nur ansehen. Werkzeuge, die Dateien ändern, GDScript ausführen, das Spiel starten oder Eingaben senden, werden ausgeblendet. |

Den Modus legst du beim Hinzufügen von Godot Wingman zu deinem KI-Client fest (`--mode`) oder im Godot-Wingman-Panel in Godot. Dort hat jede verbundene KI ihren eigenen Modus, zum Beispiel Nur-Lesen für eine KI, die plant, und vollen Zugriff für eine, die programmiert. Wenn beide unterschiedlich sind, gilt der strengere. Im Bestätigungsfenster kannst du ein Werkzeug für den Rest der Sitzung erlauben. So fragt eine lange Reihe ähnlicher Änderungen nicht jedes Mal nach.

## Sprachen

- **GDScript**: vollständig unterstützt.
- **C#**: Wenn das Projekt mit der .NET-Version von Godot geöffnet wird, kann die KI C#-Skripte schreiben und bearbeiten.
- **GDExtension (Rust, C++)**: Die KI sieht die Klassen, die deine Erweiterungen hinzufügen, mit ihren Eigenschaften, Methoden und Signalen.

Die wichtigsten End-to-End-Tests laufen mit einem GDScript-Projekt. Jede Nacht und vor jedem Release werden zusätzlich getestet: ein C#-Projekt (Godot .NET 4.7.2: ein C#-Skript wird geschrieben, mit `dotnet build` gebaut, an einen Node angehängt und im Spiel ausgeführt) und eine mit godot-rust in Rust geschriebene GDExtension (ihre Klasse wird dokumentiert, in eine Szene eingefügt, bearbeitet und im Spiel aufgerufen).

## Datenschutz

Godot Wingman läuft auf deinem Computer: keine Konten, keine Cloud. Das Einzige, was es senden kann, sind **anonyme Nutzungszahlen, und nur, wenn du einmal in Godot Ja sagst**: welche Werkzeuge wie oft und mit welcher Art von Fehlern liefen, nie dein Projekt, deine Dateien oder Prompts. [Genau, was gesendet wird](docs/TELEMETRY.md).

Um dich über neue Versionen zu informieren, lädt es höchstens einmal am Tag die Liste der Godot-Wingman-Releases von GitHub herunter. Das ist wie das Öffnen der Releases-Seite im Browser; dabei wird nichts gesendet. Abschalten mit `--no-update-check`. Wenn eine neue Version erscheint, sagt dir die KI Bescheid und installiert sie auf Wunsch. Oder du führst `godot-wingman update` aus. Ist das Addon in deinem Projekt älter als das Programm, speichert die KI deine offenen Szenen und Skripte, aktualisiert das Addon, startet Godot neu und verbindet sich wieder.

Dein KI-Client ist eine andere Sache: Alles, was die KI über Godot Wingman liest (Code, Szenen, Screenshots, Fehler), geht an das KI-Modell, das du verwendest, und gilt nach den Regeln dieses Anbieters. Damit alles auf deinem Computer bleibt, muss auch das Modell auf deinem eigenen Computer laufen.

Godot 4.5 oder neuer ist nötig. Jede Änderung wird mit Godot 4.5.2, 4.6.3, 4.7.2 und 4.8 getestet.

## Lizenz

[GNU AGPL-3.0](LICENSE). Du darfst Godot Wingman verwenden, untersuchen, ändern und weitergeben. Wenn du eine geänderte Version verbreitest oder sie anderen über ein Netzwerk anbietest, musst du ihren Quellcode unter derselben Lizenz teilen.

**Spiele, die du mit Godot Wingman machst, sind von dieser Lizenz nicht betroffen.** Das Addon läuft nur im Editor und ist nicht im exportierten Spiel enthalten. Du kannst dein Spiel unter der Lizenz deiner Wahl verkaufen.

- **Steht der KI-geschriebene Code unter der AGPL?** Nein. Die AGPL gilt nur für die Dateien von Godot Wingman selbst (Server und Ordner `addons/godot_wingman`). Was du und die KI in deinem Projekt erstellt, gehört dir.
- **Darf ich es in einer Firma benutzen?** Ja. Die Nutzung zwingt dich nicht, irgendetwas zu teilen.
- **Wann muss ich den Quellcode teilen?** Nur wenn du Godot Wingman selbst weitergibst (verändert oder unverändert) oder eine veränderte Version anderen über ein Netzwerk zur Nutzung überlässt. Dann teilst du den Quellcode dieser Version unter der AGPL-3.0.

Dies ist eine Zusammenfassung, keine Rechtsberatung. Maßgeblich ist der [Lizenztext](LICENSE).
