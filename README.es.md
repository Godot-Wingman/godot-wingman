<div align="center">

# <img src="docs/images/logo.png" alt="Godot Wingman logo: a W with two wings" width="38" align="top"> Godot Wingman

**Un servidor MCP que se ejecuta en tu computadora y permite que cualquier asistente de IA use el editor de Godot como lo haría una persona.** Puede ver el editor, crear escenas, cambiar propiedades en el inspector, escribir y revisar scripts, ejecutar el juego y jugarlo con entradas reales de teclado, y leer los errores para corregirlos.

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

> **No es oficial.** Godot Wingman es un proyecto de la comunidad. No tiene relación con la Godot Foundation ni con el proyecto Godot Engine. "Godot" es una marca de la Godot Foundation.

> **Estado: desarrollo temprano (0.x).** La versión 1.0 no saldrá hasta que el proyecto sea estable y lo hayan probado usuarios reales.

## Datos

| | |
|---|---|
| Tipo | Servidor MCP local (stdio) y un addon para el editor de Godot |
| Funciona con | Godot 4.5 o posterior, en Windows, macOS y Linux |
| Lenguajes del juego | GDScript, C#, clases de GDExtension (Rust, C++) |
| Apps de IA que se configuran solas | Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent. GitHub Copilot en VS Code, por proyecto. También sirve cualquier cliente MCP que pueda iniciar un servidor stdio |
| Herramientas | 130 en 20 grupos, 5 grupos activos al inicio: [docs/TOOLS.md](docs/TOOLS.md) |
| Sirve para | Crear escenas y scripts, ejecutar y probar el juego, encontrar y corregir errores |
| No sirve para | Godot 4.4 o anterior, ni chats de IA que solo funcionan en el navegador |
| Precio | Gratis, sin cuenta |

<p align="center">
  <a href="https://wingman.albis.dev"><b>Website</b></a> ·
  <a href="https://store.godotengine.org/asset/albis0/godot-wingman/"><b>Asset Store</b></a> ·
  <a href="#instalación-rápida"><b>Quick start</b></a> ·
  <a href="docs/INSTALL.md"><b>Installation guide</b></a> ·
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

<p align="center">
  <img src="docs/images/editor.png" alt="The Godot editor with the Godot Wingman panel in the right dock: a chat with Claude Code and the change it made" width="880">
</p>

<p align="center">
  <sub>Los recuentos de uso anónimos (qué herramientas se ejecutan, cuántas veces, con qué tipo de errores) solo se envían si dices que sí, una vez, en Godot. Nunca tu proyecto, archivos, prompts ni dirección IP. <a href="docs/TELEMETRY.md">Qué se envía exactamente</a></sub>
</p>

## Instalación rápida

Un solo comando. Windows (PowerShell):

```powershell
irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
```

macOS y Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
```

Descarga la versión más reciente, la comprueba y la añade a las aplicaciones de IA que encuentra. Después reinicia tu aplicación de IA y pide, por ejemplo: *"Abre mi proyecto de Godot en C:/games/my-game y muéstrame la escena principal."*

Más detalles en el [README en inglés](README.md) y en la [guía de instalación](docs/INSTALL.md).

<p align="center">
  <img src="docs/images/gameplay.gif" alt="A game played through Godot Wingman: the player crosses a town square, talks to a merchant and fells trees in a forest" width="640">
</p>

## En resumen

- Los cambios se hacen en el editor abierto y entran en el historial de deshacer de Godot, así que se pueden revertir con Ctrl+Z.
- La IA ve el editor, la vista 2D/3D y el juego en ejecución.
- Juega el juego con entradas reales: mantener una tecla presionada, controlar el tiempo, avanzar cuadro por cuadro, "esperar hasta que se cumpla una condición".
- Lee la documentación de la versión de Godot instalada y las clases de tus GDExtensions.
- El panel de Godot Wingman, una pestaña junto al Inspector, muestra cada cambio que hizo la IA y puede devolver scripts, escenas, recursos y ajustes al estado que tenían antes del paso que elijas.
- Checkpoints, como las partidas guardadas de un juego: se guarda uno solo cada 10 minutos mientras algo cambia y antes de cada ejecución del juego, y tú o la IA pueden guardar uno con nombre ("La pelea con el jefe funciona"). Desde el panel puedes volver a cualquiera, incluso después de cerrar Godot. Antes se guarda el estado actual. No incluyen imágenes, sonidos ni modelos.
- Cada cambio de la IA es una línea en el chat del panel. Con un clic ves el código anterior y el nuevo, o los nodos de la escena, y puedes volver a como estaba antes.
- Cuando presionas Ctrl+Z, cambias algo a mano o vuelves atrás desde el panel, la IA se entera en su siguiente paso; así no sigue trabajando sobre un estado que ya no existe.
- Varias IA que trabajan en el mismo editor (por ejemplo, Claude Code y Cursor) pueden avisarse entre sí qué van a cambiar. En la pestaña My apps del panel hablas con una IA o con todas, adjuntas archivos, nodos y capturas de pantalla, y lees sus respuestas con formato. Una IA a la que le pides que te escuche allí recibe tus mensajes al instante.
- **Wingman AI**: una IA integrada en el panel, para la que no necesitas ninguna aplicación de IA. Funciona sobre [OpenCode](https://opencode.ai) (código abierto) y empieza con un modelo gratuito sin cuenta; también puedes usar tu propia clave de API. Si OpenCode no está en tu equipo, el panel lo descarga cuando pulsas el botón.
- Las herramientas están en grupos (130 herramientas en 20 grupos: escena, inspector, script, animación, tilemap, interfaz, 3D, shader, audio, exportación, jugar el juego...). La IA activa solo los grupos que necesita.

## Modos de permiso

| Modo | Lo que puede hacer la IA |
|---|---|
| `full` (predeterminado) | Usa todas las herramientas activas. |
| `confirm` | Puede mirar libremente. Antes de cada cambio, Godot muestra lo que la IA quiere hacer (en GDScript, el código completo) y tú eliges Permitir o Rechazar. |
| `read-only` | Solo mira. Se ocultan las herramientas que modifican archivos, ejecutan GDScript, inician el juego o envían entradas. |

Puedes elegir el modo al agregar Godot Wingman a tu cliente de IA (`--mode`, ver la [guía de instalación](docs/INSTALL.md)) o en Godot, en el panel de Godot Wingman, donde cada IA conectada tiene su propio modo: por ejemplo, solo lectura para una IA que planifica y acceso total para otra que programa. Si los dos son distintos, se aplica el más estricto. En la ventana de confirmación también puedes permitir una herramienta durante el resto de la sesión, para que una serie larga de cambios parecidos no pregunte cada vez.

## Idiomas

- **GDScript**: soporte completo.
- **C#**: cuando el proyecto se abre con la versión .NET de Godot, la IA puede escribir y editar scripts de C#.
- **GDExtension (Rust, C++)**: la IA ve las clases que añaden tus extensiones, con sus propiedades, métodos y señales.

Las pruebas principales de extremo a extremo usan un proyecto de GDScript. Cada noche y antes de cada versión también se prueban por separado un proyecto de C# (Godot .NET 4.7.2: se escribe un script en C#, se compila con `dotnet build`, se añade a un nodo y se ejecuta en el juego) y una GDExtension escrita en Rust con godot-rust (su clase se documenta, se añade a una escena, se edita y se llama desde el juego).

## Privacidad

Godot Wingman se ejecuta en tu computadora: no hay cuentas ni nube. Lo único que puede enviar son **recuentos de uso anónimos, y solo si dices que sí** una vez en Godot: qué herramientas se ejecutaron, cuántas veces y con qué tipo de errores, nunca tu proyecto, archivos ni prompts. [Qué se envía exactamente](docs/TELEMETRY.md).

Para avisarte de nuevas versiones, descarga como máximo una vez al día la lista de versiones de Godot Wingman desde GitHub. Es como abrir la página de versiones en un navegador; no se envía nada. Se desactiva con `--no-update-check`. Cuando sale una versión nueva, la IA te lo dice y, si quieres, la instala; o puedes ejecutar `godot-wingman update`. Si el addon de tu proyecto es más antiguo que el programa, la IA guarda tus escenas y scripts abiertos, lo actualiza, reinicia Godot y vuelve a conectarse.

El cliente de IA es otro tema: lo que la IA lee a través de Godot Wingman (código, escenas, capturas de pantalla, errores) va al modelo de IA que uses, según las reglas de ese proveedor. Solo un modelo que funcione en tu propia computadora mantiene todo en local.

Se necesita Godot 4.5 o superior. Cada cambio se prueba con Godot 4.5.2, 4.6.3, 4.7.2 y 4.8.

## Licencia

[GNU AGPL-3.0](LICENSE). Puedes usar, estudiar, modificar y compartir Godot Wingman. Si distribuyes una versión modificada, o la ofreces a otros por red, debes compartir su código fuente con la misma licencia.

**Los juegos que hagas con Godot Wingman no se ven afectados por esta licencia.** El addon es solo una herramienta del editor y no se incluye en los juegos exportados, así que puedes vender tu juego con la licencia que quieras.

- **¿El código que escribe la IA queda bajo AGPL?** No. La AGPL cubre solo los archivos propios de Godot Wingman (el servidor y la carpeta `addons/godot_wingman`). Lo que tú y la IA creen en tu proyecto es tuyo.
- **¿Puedo usarlo en una empresa?** Sí. Usarlo no te obliga a compartir nada.
- **¿Cuándo tengo que compartir el código fuente?** Solo cuando entregas Godot Wingman en sí a otras personas, modificado o no, o cuando dejas que otros usen una versión modificada por red. Entonces compartes el código fuente de esa versión bajo AGPL-3.0.

Esto es un resumen, no un consejo legal; lo que vale es el [texto de la licencia](LICENSE).
