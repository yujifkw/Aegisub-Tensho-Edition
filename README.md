<p align="center"><img src="docs/img/banner.png" alt="Aegisub Tensho Edition" width="820"></p>

<p align="center"><a href="#português">Português</a></p>

Aegisub Tensho Edition is an unofficial build of [Aegisub](https://github.com/TypesettingTools/Aegisub) for people who subtitle edits, AMVs and nerdcore videos and publish them on YouTube. It is based on arch1t3cht's Migration Release 06 and adds the things I kept reaching for outside of Aegisub: a YouTube preview, YTT export, and the [TenshoScripts](https://github.com/yujifkw/Aegisub-TenshoScripts) tools built in. Not affiliated with or endorsed by the Aegisub Project or arch1t3cht.

It installs on its own and keeps its settings in its own folder, so it can sit next to a regular Aegisub without touching it.

## What's different

- **YouTube preview.** A panel next to the video shows how the subtitles will look on YouTube (PC, Android and iOS) and follows playback, seeking and frame stepping.
- **YTT export.** Converts the open file to `.ytt` with YTSubConverter, using the same per-style options (shadows, karaoke highlight, background image), and saves it next to the `.ass`. Toolbar button or <kbd>Ctrl+Shift+Y</kbd>.
- **TenshoScripts built in.** All tools are in a side panel, with favorites on <kbd>Alt+1</kbd>…<kbd>Alt+9</kbd>. Tool windows have a live preview of the effect. Exclusive tools still need a license key.
- **Focus and Classic modes.** Focus hides the menus and options most people never use; Classic shows everything.
- **Themes.** Dark and light themes that cover the grid, audio and video areas, plus the original look.
- **Command palette.** <kbd>Ctrl+Space</kbd> searches every command, macro and tool.
- **Video resizer** for working at 1080p on a 720p or 4K source.
- **Shortcuts for line editing**:

  | Action | Shortcut |
  | :--- | :--- |
  | Insert line before / after | <kbd>Ctrl+Q</kbd> / <kbd>Ctrl+E</kbd> |
  | Insert at video time, before / after | <kbd>Ctrl+Shift+Q</kbd> / <kbd>Ctrl+Shift+E</kbd> |
  | Duplicate lines | <kbd>Ctrl+D</kbd> |
  | Split before / after current frame | <kbd>Alt+D</kbd> / <kbd>Ctrl+Shift+D</kbd> |

  All shortcuts can be changed in *Preferences → Hotkeys*.

Everything from upstream Aegisub and arch1t3cht's branch is still there: folders, the perspective tool, libass rendering, Lua automation.

## Installing

Requirements: Windows 10 (version 1809 / build 17763 or newer; 22H2 recommended) or Windows 11, 64-bit. The installer is built with .NET 10, whose supported Windows 10 Home/Pro build is 22H2 (LTSC 2019/2021 are also supported). The YouTube preview uses the WebView2 Runtime: Windows 11 already has it, but on Windows 10 it may need to be installed separately from https://developer.microsoft.com/microsoft-edge/webview2/ (the installer checks and warns).

1. Download `AegisubTenshoEdition-<version>-setup.exe` from [Releases](../../releases).
2. Run it. No administrator rights needed; it installs for the current user.
3. `.ass` and `.ssa` files are set to open in Tensho Edition, with their own icon.

The app checks the Releases page for new versions and installs them only after you confirm.

## Building from source

You need Visual Studio 2022 or newer with the C++ workload, Python with Meson and Ninja, Node.js 22+, the .NET 10 SDK and Inno Setup 6.

```powershell
git clone --recurse-submodules https://github.com/yujifkw/Aegisub-Tensho-Edition.git
cd Aegisub-Tensho-Edition
powershell -ExecutionPolicy Bypass -File dist\build-aegisub.ps1 -SkipTests
powershell -ExecutionPolicy Bypass -File dist\build.ps1 -Version 0.5.0 -AegisubSource local
```

Run `build-aegisub.ps1` from Git Bash (it uses `env` from Git for the portable step). The installer ends up in `dist-build\out\`.

| Folder | Contents |
| :--- | :--- |
| `aegisub/` | The Aegisub fork (C++), branch `tensho` |
| `renderer/` | YouTube preview (TypeScript) |
| `companion/` | Preview service and YTT export (.NET) |
| `automation/` | Lua glue between Aegisub and the preview |
| `dist/` | Build scripts, installer, themes |

## License

Aegisub is BSD 3-Clause, and so are the changes in the `aegisub/` fork. YTSubConverter is MIT. The installer ships every third-party license in the `licencas` folder, with a summary in `NOTICE.txt`. The free TenshoScripts tools are MIT; the exclusive tools are not part of this repository.

The Tensho Edition logo, splash screen, application icon and `.ass`/`.ssa` file icons are original artwork made for this fork and are not part of upstream Aegisub. This is an unofficial fork, not affiliated with or endorsed by the Aegisub Project or arch1t3cht.

Made by [Tensho](https://x.com/otenshy).

---

## Português

O Aegisub Tensho Edition é uma versão não oficial do [Aegisub](https://github.com/TypesettingTools/Aegisub) para quem legenda edits, AMVs e nerdcore e publica no YouTube. A base é a Migration Release 06 do arch1t3cht, com o que eu sempre precisava fora do Aegisub: prévia do YouTube, exportação para YTT e as ferramentas do [TenshoScripts](https://github.com/yujifkw/Aegisub-TenshoScripts) já integradas. Não é afiliado nem endossado pelo Projeto Aegisub ou pelo arch1t3cht.

Ele tem instalação e configuração próprias, então convive com um Aegisub comum sem mexer nele.

### O que muda

- **Prévia do YouTube** ao lado do vídeo, nas visões PC, Android e iOS, acompanhando o play, a busca e o avanço por quadro.
- **Exportar YTT** com o YTSubConverter, com as mesmas opções por estilo (sombras, destaque do karaokê, imagem de fundo). O `.ytt` vai para a pasta do `.ass`. Botão na barra ou <kbd>Ctrl+Shift+Y</kbd>.
- **TenshoScripts integrado** num painel lateral, com favoritas em <kbd>Alt+1</kbd>…<kbd>Alt+9</kbd> e prévia ao vivo nas janelas das ferramentas. As exclusivas continuam pedindo a chave de licença.
- **Modos Foco e Clássico.** O Foco esconde o que quase ninguém usa; o Clássico mostra tudo.
- **Temas** escuro e claro, que pintam também a grade, o áudio e o vídeo, além do visual original.
- **Paleta de comandos** em <kbd>Ctrl+Space</kbd>.
- **Redimensionador de vídeo**, para legendar em 1080p com fonte em 720p ou 4K.
- **Atalhos de linha:** <kbd>Ctrl+Q</kbd>/<kbd>Ctrl+E</kbd> inserem antes/depois, <kbd>Ctrl+Shift+Q</kbd>/<kbd>Ctrl+Shift+E</kbd> inserem no tempo do vídeo, <kbd>Ctrl+D</kbd> duplica, <kbd>Alt+D</kbd>/<kbd>Ctrl+Shift+D</kbd> dividem antes/depois do quadro atual. Todos podem ser trocados em *Preferências → Atalhos*.

### Instalação

Windows 10 (versão 1809 / build 17763 ou mais nova; 22H2 recomendada) ou Windows 11, 64 bits. O instalador é feito com .NET 10, cuja build suportada no Windows 10 Home/Pro é a 22H2 (LTSC 2019/2021 também são suportadas). A prévia usa o WebView2 Runtime: o Windows 11 já vem com ele, mas no Windows 10 pode ser preciso instalá-lo à parte em https://developer.microsoft.com/microsoft-edge/webview2/ (o instalador verifica e avisa).

1. Baixe o `AegisubTenshoEdition-<versão>-setup.exe` em [Releases](../../releases).
2. Execute. Não precisa de administrador; instala para o usuário atual.
3. Os arquivos `.ass` e `.ssa` passam a abrir no Tensho Edition, com ícone próprio.

O programa procura versões novas na página de Releases e só instala depois que você confirma.

### Licença

O Aegisub e as mudanças do fork são BSD de 3 cláusulas; o YTSubConverter é MIT. O instalador traz todas as licenças de terceiros na pasta `licencas`, com um resumo em `NOTICE.txt`. As ferramentas gratuitas do TenshoScripts são MIT; as exclusivas não fazem parte deste repositório.

O logo, a tela de abertura, o ícone do aplicativo e os ícones de arquivo `.ass`/`.ssa` do Tensho Edition são artes originais feitas para este fork e não fazem parte do Aegisub original. Esta é uma versão não oficial, sem afiliação ou endosso do Projeto Aegisub ou do arch1t3cht.

Feito por [Tensho](https://x.com/otenshy).
