<div align="center">

# <img src="docs/images/logo.png" alt="Godot Wingman logo: a W with two wings" width="38" align="top"> Godot Wingman

**Un serveur MCP qui fonctionne sur votre ordinateur et permet à n'importe quel assistant IA d'utiliser l'éditeur Godot comme le ferait une personne.** Il peut voir l'éditeur, construire des scènes, modifier des propriétés dans l'inspecteur, écrire et vérifier des scripts, jouer au jeu avec de vraies touches du clavier, lire les erreurs et les corriger.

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

> **Non officiel.** Godot Wingman est un projet communautaire. Il n'a aucun lien avec la Godot Foundation ni avec le projet Godot Engine. « Godot » est une marque de la Godot Foundation.

> **Statut : développement précoce (0.x).** La version 1.0 ne sortira pas avant que le projet soit stable et testé par de vrais utilisateurs.

## Informations

| | |
|---|---|
| Type | Serveur MCP local (stdio) et un addon pour l'éditeur Godot |
| Fonctionne avec | Godot 4.5 et plus récent, sous Windows, macOS et Linux |
| Langages du jeu | GDScript, C#, classes de GDExtension (Rust, C++) |
| Applications IA configurées automatiquement | Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent. GitHub Copilot dans VS Code, par projet. Tout autre client MCP capable de lancer un serveur stdio convient aussi |
| Outils | 130 en 20 groupes, 5 groupes actifs au départ : [docs/TOOLS.md](docs/TOOLS.md) |
| Convient pour | Créer des scènes et des scripts, lancer et tester le jeu, trouver et corriger les erreurs |
| Ne convient pas pour | Godot 4.4 et plus ancien, ou les chats IA qui ne fonctionnent que dans le navigateur |
| Prix | Gratuit, sans compte |

<p align="center">
  <a href="https://wingman.albis.dev"><b>Website</b></a> ·
  <a href="https://store.godotengine.org/asset/albis0/godot-wingman/"><b>Asset Store</b></a> ·
  <a href="#installation-rapide"><b>Quick start</b></a> ·
  <a href="docs/INSTALL.md"><b>Installation guide</b></a> ·
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

<p align="center">
  <img src="docs/images/editor.png" alt="The Godot editor with the Godot Wingman panel in the right dock: a chat with Claude Code and the change it made" width="880">
</p>

<p align="center">
  <sub>Des compteurs d'usage anonymes (quels outils s'exécutent, combien de fois, avec quels types d'erreurs) ne sont envoyés que si tu dis oui, une seule fois, dans Godot. Jamais ton projet, tes fichiers, tes prompts ni ton adresse IP. <a href="docs/TELEMETRY.md">Ce qui est envoyé, exactement</a></sub>
</p>

## Installation rapide

Une seule commande. Windows (PowerShell) :

```powershell
irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
```

macOS et Linux :

```sh
curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
```

Elle télécharge la dernière version, la vérifie et l'ajoute aux applications d'IA qu'elle trouve. Redémarrez ensuite votre application d'IA et demandez par exemple : *"Ouvre mon projet Godot dans C:/games/my-game et montre-moi la scène principale."*

Pour plus de détails, voir le [README en anglais](README.md) et le [guide d'installation](docs/INSTALL.md).

<p align="center">
  <img src="docs/images/gameplay.gif" alt="A game played through Godot Wingman: the player crosses a town square, talks to a merchant and fells trees in a forest" width="640">
</p>

## En bref

- Les changements se font dans l'éditeur ouvert et entrent dans l'historique d'annulation de Godot : on peut les annuler avec Ctrl+Z.
- L'IA voit l'éditeur, les vues 2D et 3D et le jeu en cours.
- Elle joue avec de vraies entrées : maintenir une touche, gérer le timing, avancer image par image, « attendre jusqu'à ce que ... ».
- Elle lit la documentation de la version de Godot installée et les classes de vos GDExtension.
- Le panneau Godot Wingman, un onglet à côté de l'Inspecteur, liste chaque changement fait par l'IA. Il peut remettre les scripts, scènes, ressources et réglages dans leur état d'avant l'étape choisie.
- Des checkpoints, comme les sauvegardes d'un jeu : il s'en crée un toutes les 10 minutes tant que quelque chose change et avant chaque lancement du jeu, et vous ou l'IA pouvez en enregistrer un avec un nom (« Le combat de boss fonctionne »). Depuis le panneau, on revient à n'importe lequel, même après avoir fermé Godot. L'état actuel est d'abord enregistré. Les images, les sons et les modèles ne sont pas inclus.
- Chaque changement de l'IA est une ligne dans le chat du panneau. Un clic montre l'ancien et le nouveau code, ou les nœuds de la scène, et permet de revenir à l'état d'avant.
- Quand vous appuyez sur Ctrl+Z, modifiez quelque chose à la main ou revenez en arrière depuis le panneau, l'IA l'apprend à son étape suivante. Elle ne continue pas à travailler sur un état qui n'existe plus.
- Plusieurs IA dans le même éditeur (par exemple Claude Code et Cursor) peuvent se dire ce qu'elles vont modifier. Dans l'onglet My apps du panneau, vous parlez à une IA ou à toutes, joignez des fichiers, des nœuds et des captures d'écran, et lisez leurs réponses mises en forme. Une IA à qui vous demandez de vous écouter là-bas reçoit vos messages tout de suite.
- **Wingman AI** : une IA intégrée au panneau, sans application d'IA à installer. Elle tourne sur [OpenCode](https://opencode.ai) (open source) et démarre avec un modèle gratuit sans compte ; vous pouvez aussi utiliser votre propre clé d'API. Si OpenCode n'est pas sur votre ordinateur, le panneau le télécharge quand vous appuyez sur le bouton.
- Les outils sont regroupés : 130 outils dans 20 groupes (scène, inspecteur, script, animation, tilemap, interface, 3D, shader, son, export, lancer le jeu...). L'IA n'active que les groupes dont elle a besoin.

## Modes d'autorisation

| Mode | Ce que l'IA peut faire |
|---|---|
| `full` (par défaut) | Utilise tous les outils activés. |
| `confirm` | Regarde librement. Avant chaque modification, Godot montre ce que l'IA veut faire (pour le GDScript, le code entier) et vous choisissez Autoriser ou Refuser. |
| `read-only` | Regarde seulement. Les outils qui modifient des fichiers, exécutent du GDScript, lancent le jeu ou envoient des entrées sont masqués. |

Vous pouvez choisir le mode quand vous ajoutez Godot Wingman à votre client IA (`--mode`), ou dans Godot, depuis le panneau Godot Wingman, où chaque IA connectée a son propre mode : par exemple lecture seule pour une IA qui planifie et accès complet pour une IA qui code. Si les deux diffèrent, c'est le mode le plus strict qui s'applique. Dans la fenêtre de confirmation, vous pouvez aussi autoriser un outil pour le reste de la session. Ainsi, une longue série de modifications semblables ne demande pas la permission à chaque fois.

## Langages

- **GDScript** : prise en charge complète.
- **C#** : l'IA peut écrire et modifier des scripts C# quand le projet est ouvert avec la version .NET de Godot.
- **GDExtension (Rust, C++)** : l'IA voit les classes ajoutées par vos extensions, avec leurs propriétés, méthodes et signaux.

Les principaux tests de bout en bout utilisent un projet GDScript. Chaque nuit, et avant chaque version, des tests séparés vérifient aussi un projet C# (Godot .NET 4.7.2 : un script C# est écrit, compilé avec `dotnet build`, attaché à un nœud et exécuté dans le jeu) et une GDExtension écrite en Rust avec godot-rust (sa classe est documentée, ajoutée à une scène, modifiée et appelée dans le jeu).

## Confidentialité

Godot Wingman fonctionne sur votre ordinateur : pas de compte, pas de cloud. La seule chose qu'il peut envoyer, ce sont des **compteurs d'usage anonymes, et seulement si vous dites oui** une fois dans Godot : quels outils ont tourné, combien de fois et avec quels types d'erreurs, jamais votre projet, vos fichiers ni vos prompts. [Ce qui est envoyé exactement](docs/TELEMETRY.md).

Pour vous prévenir des nouvelles versions, il télécharge au plus une fois par jour la liste des versions de Godot Wingman depuis GitHub. C'est comme ouvrir la page des versions dans un navigateur. Rien n'est envoyé. Vous pouvez désactiver cette vérification avec `--no-update-check`. Quand une nouvelle version sort, l'IA vous le dit et peut l'installer si vous êtes d'accord. Vous pouvez aussi lancer `godot-wingman update`. Si l'addon de votre projet est plus ancien que le programme, l'IA enregistre vos scènes et scripts ouverts, met l'addon à jour, redémarre Godot et se reconnecte.

Votre client IA est un sujet à part : ce que l'IA lit via Godot Wingman (code, scènes, captures d'écran, erreurs) est envoyé au modèle d'IA que vous utilisez, selon les règles de ce fournisseur. Seul un modèle qui tourne sur votre propre ordinateur garde tout en local.

Godot 4.5 ou plus récent est requis. Chaque modification est testée avec Godot 4.5.2, 4.6.3, 4.7.2 et 4.8.

## Licence

[GNU AGPL-3.0](LICENSE). Vous pouvez utiliser, étudier, modifier et partager Godot Wingman. Si vous distribuez une version modifiée, ou si vous la proposez à d'autres via un réseau, vous devez partager son code source sous la même licence.

**Les jeux que vous créez avec Godot Wingman ne sont pas concernés par cette licence.** L'addon est un outil de l'éditeur. Il n'est pas inclus dans les jeux exportés, donc votre jeu peut avoir la licence de votre choix et être vendu librement.

- **Le code écrit par l'IA pour moi est-il sous AGPL ?** Non. L'AGPL couvre seulement les fichiers de Godot Wingman lui-même : le serveur et le dossier `addons/godot_wingman`. Ce que vous et l'IA créez dans votre projet vous appartient.
- **Puis-je l'utiliser au travail, dans une entreprise ?** Oui. Utiliser Godot Wingman ne vous oblige à rien partager.
- **Quand dois-je partager le code source ?** Seulement quand vous donnez Godot Wingman lui-même à d'autres, modifié ou non, ou quand vous laissez d'autres utiliser une version modifiée via un réseau.

Ceci est un résumé, pas un avis juridique. Ce qui fait foi, c'est le [texte de la licence](LICENSE).
