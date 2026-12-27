<div align="center">

# <img src="docs/images/logo.png" alt="Godot Wingman logo: a W with two wings" width="38" align="top"> Godot Wingman

**Um servidor MCP que roda no seu computador e permite que qualquer assistente de IA use o editor do Godot do mesmo jeito que uma pessoa usaria.** Ele consegue ver o editor, montar cenas, mudar propriedades no inspetor, escrever e verificar scripts, rodar o jogo e jogá-lo com entradas reais de teclado, além de ler os erros e corrigi-los.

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

> **Não é oficial.** Godot Wingman é um projeto da comunidade. Não tem vínculo com a Godot Foundation nem com o projeto Godot Engine. "Godot" é uma marca da Godot Foundation.

> **Status: desenvolvimento inicial (0.x).** A versão 1.0 só vai sair quando o projeto estiver estável e tiver sido bem testado por usuários reais.

## Informações

| | |
|---|---|
| Tipo | Servidor MCP local (stdio) e um addon para o editor do Godot |
| Funciona com | Godot 4.5 ou mais recente, no Windows, macOS e Linux |
| Linguagens do jogo | GDScript, C#, classes de GDExtension (Rust, C++) |
| Apps de IA configurados automaticamente | Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent. GitHub Copilot no VS Code, por projeto. Também funciona qualquer cliente MCP que consiga iniciar um servidor stdio |
| Ferramentas | 130 em 20 grupos, 5 grupos ativos no início: [docs/TOOLS.md](docs/TOOLS.md) |
| Serve para | Criar cenas e scripts, rodar e testar o jogo, encontrar e corrigir erros |
| Não serve para | Godot 4.4 ou anterior, nem chats de IA que só funcionam no navegador |
| Preço | Grátis, sem conta |

<p align="center">
  <a href="https://wingman.albis.dev"><b>Website</b></a> ·
  <a href="https://store.godotengine.org/asset/albis0/godot-wingman/"><b>Asset Store</b></a> ·
  <a href="#instalação-rápida"><b>Quick start</b></a> ·
  <a href="docs/INSTALL.md"><b>Installation guide</b></a> ·
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

<p align="center">
  <img src="docs/images/editor.png" alt="The Godot editor with the Godot Wingman panel in the right dock: a chat with Claude Code and the change it made" width="880">
</p>

<p align="center">
  <sub>Contagens de uso anônimas (quais ferramentas rodam, quantas vezes, com que tipo de erros) só são enviadas se você disser sim, uma vez, no Godot. Nunca seu projeto, arquivos, prompts ou endereço IP. <a href="docs/TELEMETRY.md">O que é enviado, exatamente</a></sub>
</p>

## Instalação rápida

Um único comando. Windows (PowerShell):

```powershell
irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
```

macOS e Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
```

Ele baixa a versão mais recente, verifica e adiciona aos aplicativos de IA que encontrar. Depois reinicie seu aplicativo de IA e peça, por exemplo: *"Abra meu projeto Godot em C:/games/my-game e me mostre a cena principal."*

Para mais detalhes, veja o [README em inglês](README.md) e o [guia de instalação](docs/INSTALL.md).

<p align="center">
  <img src="docs/images/gameplay.gif" alt="A game played through Godot Wingman: the player crosses a town square, talks to a merchant and fells trees in a forest" width="640">
</p>

## Em resumo

- As mudanças são feitas no editor aberto e entram no histórico de desfazer do Godot, então dá para desfazer com Ctrl+Z.
- A IA vê o editor, a visualização 2D/3D e o jogo em execução.
- Ela joga o jogo com entradas reais: manter uma tecla pressionada, controlar o tempo, avançar quadro a quadro, "esperar até que uma condição seja verdadeira".
- Ela lê a documentação da versão do Godot instalada e as classes das suas GDExtensions.
- O painel do Godot Wingman, uma aba ao lado do Inspetor, lista cada mudança feita pela IA e pode devolver scripts, cenas, recursos e configurações ao estado que tinham antes do passo que você escolher.
- Checkpoints, como os saves de um jogo: um é salvo sozinho a cada 10 minutos enquanto algo muda e antes de cada execução do jogo, e você ou a IA podem salvar um com nome ("A luta com o chefe funciona"). Pelo painel dá para voltar a qualquer um, mesmo depois de fechar o Godot. Antes disso, o estado atual é salvo. Imagens, sons e modelos não estão incluídos.
- Cada mudança da IA é uma linha no chat do painel. Com um clique você vê o código antigo e o novo, ou os nós da cena, e pode voltar para como estava antes dela.
- Quando você aperta Ctrl+Z, mexe em algo manualmente ou volta pelo painel, a IA fica sabendo no próximo passo; assim ela não continua trabalhando sobre um estado que não existe mais.
- Várias IAs no mesmo editor (por exemplo, Claude Code e Cursor) podem avisar umas às outras o que vão mudar. Na aba My apps do painel você conversa com uma IA ou com todas, anexa arquivos, nós e capturas de tela, e lê as respostas formatadas. Uma IA a quem você pede para te ouvir ali recebe suas mensagens na hora.
- **Wingman AI**: uma IA embutida no painel, sem precisar de nenhum aplicativo de IA. Ela roda sobre o [OpenCode](https://opencode.ai) (código aberto) e começa com um modelo gratuito sem conta; você também pode usar sua própria chave de API. Se o OpenCode não estiver no seu computador, o painel o baixa quando você aperta o botão.
- As ferramentas são organizadas em grupos (130 ferramentas em 20 grupos: cena, inspetor, script, animação, tilemap, interface, 3D, shader, áudio, exportação, jogar o jogo...). A IA ativa só os grupos de que precisa.

## Modos de permissão

| Modo | O que a IA pode fazer |
|---|---|
| `full` (padrão) | Usa todas as ferramentas ativas. |
| `confirm` | Pode olhar livremente. Antes de cada mudança, o Godot mostra o que a IA quer fazer (em GDScript, o código inteiro) e você escolhe Permitir ou Negar. |
| `read-only` | Só olha. As ferramentas que alteram arquivos, executam GDScript, iniciam o jogo ou enviam entradas ficam ocultas. |

Você pode escolher o modo ao adicionar o Godot Wingman ao seu cliente de IA (`--mode`, veja o [guia de instalação](docs/INSTALL.md)) ou no Godot, no painel do Godot Wingman, onde cada IA conectada tem o próprio modo: por exemplo, somente leitura para uma IA que planeja e acesso total para outra que programa. Se os dois forem diferentes, vale o mais restrito. Na janela de confirmação, você também pode liberar uma ferramenta até o fim da sessão, para que uma série longa de mudanças parecidas não pergunte toda vez.

## Idiomas

- **GDScript**: suporte completo.
- **C#**: quando o projeto é aberto com a versão .NET do Godot, a IA pode escrever e editar scripts em C#.
- **GDExtension (Rust, C++)**: a IA vê as classes que as suas extensões adicionam, com suas propriedades, métodos e sinais.

Os testes principais de ponta a ponta usam um projeto em GDScript. Toda noite e antes de cada versão, também são testados separadamente um projeto em C# (Godot .NET 4.7.2: um script em C# é escrito, compilado com `dotnet build`, anexado a um nó e executado no jogo) e uma GDExtension escrita em Rust com godot-rust (a classe é documentada, adicionada a uma cena, editada e chamada no jogo).

## Privacidade

O Godot Wingman roda no seu computador: não tem conta, não tem nuvem. A única coisa que ele pode enviar são **contagens de uso anônimas, e só se você disser sim** uma vez no Godot: quais ferramentas rodaram, quantas vezes e com que tipo de erros, nunca seu projeto, arquivos ou prompts. [O que é enviado exatamente](docs/TELEMETRY.md).

Para avisar sobre novas versões, ele baixa no máximo uma vez por dia a lista de versões do Godot Wingman no GitHub. É como abrir a página de versões no navegador; nada é enviado. Pode ser desligado com `--no-update-check`. Quando sai uma versão nova, a IA avisa você e, se quiser, instala; ou você pode rodar `godot-wingman update`. Se o addon do seu projeto for mais antigo que o programa, a IA salva suas cenas e scripts abertos, atualiza o addon, reinicia o Godot e se conecta de novo.

O cliente de IA é outro assunto: o que a IA lê pelo Godot Wingman (código, cenas, capturas de tela, erros) vai para o modelo de IA que você usa, sob as regras daquele fornecedor. Só um modelo rodando no seu próprio computador mantém tudo local.

É preciso Godot 4.5 ou superior. Cada mudança é testada com Godot 4.5.2, 4.6.3, 4.7.2 e 4.8.

## Licença

[GNU AGPL-3.0](LICENSE). Você pode usar, estudar, alterar e compartilhar o Godot Wingman. Se distribuir uma versão alterada, ou oferecê-la a outras pessoas pela rede, precisa compartilhar o código-fonte dela com a mesma licença.

**Os jogos que você fizer com o Godot Wingman não são afetados por essa licença.** O addon é uma ferramenta só do editor e não entra nos jogos exportados, então o seu jogo pode ter a licença que quiser e ser vendido livremente.

- **O código que a IA escreve para mim fica sob a AGPL?** Não. A AGPL cobre só os arquivos do próprio Godot Wingman: o servidor e a pasta `addons/godot_wingman`. O que você e a IA criam no seu projeto é seu.
- **Posso usar em uma empresa?** Sim. Usar o Godot Wingman não obriga você a compartilhar nada.
- **Quando eu tenho que compartilhar o código-fonte?** Só quando você entrega o próprio Godot Wingman a outras pessoas, alterado ou não, ou deixa outras pessoas usarem uma versão alterada pela rede. Aí você compartilha o código-fonte dessa versão sob a AGPL-3.0.

Isto é um resumo, não aconselhamento jurídico; o que vale é o [texto da licença](LICENSE).
