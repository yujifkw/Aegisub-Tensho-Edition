# companion (TenshoPreview)

Janela que mostra a legenda atual do Aegisub como ela fica no player do YouTube, sobre o próprio vídeo. App .NET 8 (WinForms + WebView2) que hospeda a página de `renderer/app/`. O log de falhas fica em `%LOCALAPPDATA%\TenshoEdition\companion.log`.

## Como funciona

O Lua (`automation/tensho_preview.lua`) grava, em `%APPDATA%\TenshoEdition\preview\`, `live.ass` (a legenda da memória do Aegisub) e `command.json` (`seq`, `cmd` = `open`/`update`/`seek`, vídeo, tempo, fps). Sempre escreve num `.tmp` e renomeia. O companion observa a pasta, converte o ASS para YTT em memória (debounce de 300 ms, thread de fundo) e manda o YTT para a página.

## Build

```
cd renderer && npm install && npm run build:app     # gera renderer/dist-app
dotnet build companion -c Release                   # copia a página para <saída>\app
dotnet test companion/tests/TenshoPreview.Tests
```

Executável: `companion/bin/Release/net8.0-windows/TenshoPreview.exe`.

## Instalar no Aegisub

1. Copie `automation/tensho_preview.lua` para `%APPDATA%\Aegisub\automation\autoload\` e recarregue os scripts (menu Automação).
2. Na primeira vez que usar `Tensho/Preview YT/Abrir`, o Aegisub pergunta onde está o `TenshoPreview.exe`; o caminho fica salvo em `%APPDATA%\Aegisub\tensho_global.conf` (chave `preview_exe:`). Para trocar, edite essa linha.
3. Binds sugeridos (Opções > Atalhos > Automação):
   - `Tensho/Preview YT/Atualizar`: `F5`
   - `Tensho/Preview YT/Ir para o frame atual`: `Shift+F5`
   - `Tensho/Preview YT/Abrir`: `Ctrl+F5`

## Configurações (`%APPDATA%\TenshoEdition\settings.json`)

- `styleOptions`: caminho do `StyleOptions.xml` do usuário (opções do usuário primeiro, padrões embutidos depois, como no YTSubConverter.exe).
- `ytscExe`: caminho do `YTSubConverter.exe`; sem `styleOptions`, usa o `StyleOptions.xml` ao lado dele.
- Visão (desktop, cinema, tela cheia, celular retrato/paisagem, app Android/iOS aproximados), opções do espectador, controles, velocidade, "repetir legenda" e posição/tamanho da janela são gravados sozinhos.

## Atualizações

Só funcionam rodando de uma instalação do Edition (o companion fica em `{app}\tensho\companion\` e acha o `{app}\tensho-edition.json`, com `version` e `scripts_version`). Fora disso o atualizador fica desligado e explica por quê.

- **Quando checa**: ao abrir, no máximo a cada 24 h (`lastUpdateCheck`), em segundo plano e em silêncio se falhar (só grava `%LOCALAPPDATA%\TenshoEdition\update.log`). `"autoCheckUpdates": false` desliga. A macro `Tensho/Verificar atualizações` (Aegisub) abre o companion com `--check-updates`, que força a checagem e mostra o resultado mesmo sem novidade.
- **Aviso** no topo da página: "Ver novidades / Atualizar / Depois". "Depois" (`dismissedUpdate`) esconde o aviso até sair uma versão mais nova. Nada é instalado sem o clique em Atualizar.
- **Manifesto**: `latest.json` do release (`version`, `date`, `notes_pt/en`, `min_auto`, `packages.setup|scripts` com `url`, `sha256`, `size`, `version`). URL padrão `https://github.com/yujifkw/Aegisub-Tensho-Edition/releases/latest/download/latest.json`; troque com `updateManifestUrl` em `settings.json` (aceita `file:///` e `http://localhost:porta/`, para testes).
- **Só scripts** (há `scripts` com versão maior que `scripts_version` e o `setup` não é mais novo que o instalado): baixa para `%LOCALAPPDATA%\TenshoEdition\updates\`, confere tamanho e SHA-256, extrai e copia por cima de `{app}\automation\` (backup dos substituídos em `{app}\tensho\backup\<versão antiga>\`; se algo falhar no meio, desfaz) e grava `scripts_version`. Depois: recarregar os scripts no Aegisub.
- **Completa** (`setup` com versão maior): baixa e confere o SHA-256, recusa continuar se houver `aegisub.exe` aberto **dentro** da instalação (o Aegisub de outro lugar é ignorado; nenhum processo é morto), roda o instalador com `/SILENT /SUPPRESSMSGBOXES /NORESTART /DIR="{app}" /RELAUNCH=1` e fecha o companion; o instalador o reabre ao terminar.
- **Segurança**: download só por HTTPS em `github.com`, `objects.githubusercontent.com` e `release-assets.githubusercontent.com` (redirecionamentos conferidos um a um); `file://` e `localhost` só quando o próprio manifesto é local. SHA-256 divergente apaga o arquivo e cancela.
- **Testes**: `TENSHO_SETTINGS_DIR=<pasta>` faz o companion ler `settings.json` dali (e usar `<pasta>\preview` e `<pasta>\local` no lugar de `%APPDATA%`/`%LOCALAPPDATA%\TenshoEdition`, com mutex próprio). `--apply-update-noninteractive` checa e aplica sem janela (código de saída 0 ok/nada, 1 erro, 2 Aegisub aberto); resultado em `update.log`.

### Gerar um release

`dist/release.ps1 -Version 0.1.1 [-ScriptsOnly] [-Notes "…"] [-Publish]`: confere git limpo e versão maior que a última tag `v*`, roda `dist/build.ps1`, gera em `dist-build/out/` o setup, `tensho-scripts-<v>.zip` e `latest.json` (SHA-256 e tamanhos). Sem `-Publish` para por aí e lista o que publicaria; com `-Publish` cria o release `v<versão>` como **rascunho** no GitHub (`gh release create --draft`) com setup, zip e `latest.json`. `-ScriptsOnly` não gera instalador e reaproveita o `setup` do `latest.json` anterior. Para testar localmente: `-AllowDirty -BaseUrl http://127.0.0.1:8765 -AppGuid <guid de teste>` e sirva `dist-build/out` por HTTP.

## Vídeo que o navegador não toca

Se o WebView2 recusar o vídeo (MKV/HEVC etc.) e houver `ffmpeg` no PATH, o companion gera um proxy H.264/AAC 720p em `%LOCALAPPDATA%\TenshoEdition\proxy\` e troca para ele. Vídeos precisam estar numa unidade local (C:, D:...).

## Controles de tempo e teclas da janela

Barra embaixo do player: progresso clicável/arrastável com um traço por legenda do YTT, \|◀ legenda anterior, −5 s, −1 frame, play/pause, +1 frame, +5 s, próxima legenda ▶\|, velocidade (0,25 a 2), "Repetir legenda" e o tempo atual editável (digite `1:39.20`, segundos ou um número de frame e Enter).

| Tecla | Ação |
| :--- | :--- |
| Espaço / K | play/pause / pausa |
| ← / → ; `,` / `.` | 1 frame |
| Shift+← / Shift+→ ; J / L | 5 s |
| Ctrl+← / Ctrl+→ | legenda anterior / próxima (ignora eventos a menos de 2 frames do atual) |
| R | repetir a legenda sob o cursor |
| 1 a 7 | Desktop, Cinema, Tela cheia, Celular (retrato), Celular (paisagem), App Android (aprox.), App iOS (aprox.) |

As teclas não valem quando o foco está no campo de tempo. As visões "App Android/iOS" vêm da documentação do YTSubConverter, não de captura, e mostram o selo "aproximado".

## Modo serviço (`--serve`)

`TenshoPreview.exe --serve` roda sem janela, sem mutex e sem WebView2: lê uma requisição JSON por linha no stdin e responde uma por linha no stdout (UTF-8); encerra quando o stdin fecha. É o que o painel nativo do Aegisub (etapa 2.1) usa.

| Requisição | Resposta |
| :--- | :--- |
| `{"id":1,"op":"ping"}` | `{"id":1,"pong":true}` |
| `{"id":2,"op":"convert","ass":"<texto do .ass>"}` | `{"id":2,"ytt":"...","ms":41.2,"warnings":[]}` ou `{"id":2,"error":"..."}` |
| `{"id":3,"op":"proxy","video":"C:\\v.mkv"}` | `{"id":3,"progress":0.4}` (várias) e depois `{"id":3,"path":"...mp4"}` ou `{"id":3,"error":"..."}` |

As respostas podem sair fora de ordem; use o `id`. As opções de estilo são as de sempre (`settings.json`).


## Exportar YTT (`--export-ytt`, etapa 2.14)

`TenshoPreview.exe --export-ytt <arquivo.ass> [--lang pt|en] [--theme dark] [--options <StyleOptions.xml>] [--style <nome>] [--screenshot <png>] [--no-ui [--overwrite]]` é o que o comando **Exportar YTT (YTSubConverter)...** do Aegisub chama (menu de contexto da grade, menu Arquivo e Ctrl+Shift+Y). Sem mutex nem WebView2.

- Abre uma janela com as **opções por estilo** do YTSubConverter (as únicas opções de conversão que ele tem): tipos de sombra (brilho, chanfro, sombra suave, sombra dura), "usar para karaokê", "destacar a palavra atual" com as cores de texto, contorno e sombra, e imagem de fundo. As regras de habilitar são as do `MainForm` dele; os estilos embutidos aparecem sem edição.
- Ao confirmar, grava o `.ytt` ao lado do `.ass`, com o mesmo nome, pelo mesmo caminho do botão Convert (`AssDocument(arquivo, opções)` + `YttDocument.Save`), e pergunta antes de sobrescrever.
- As opções personalizadas ficam no `StyleOptions.xml` configurado (`styleOptions` ou ao lado do `ytscExe`) ou, na falta dele, em `%APPDATA%\TenshoEdition\StyleOptions.xml`; o preview passa a ler o mesmo arquivo, para mostrar o que será exportado.
- Resposta no stdout, uma linha JSON: `{"ok":true,"path":"..."}`, `{"ok":false,"cancelled":true}` ou `{"ok":false,"error":"..."}`. Saída: 0 gravou, 1 erro, 2 cancelado. `--no-ui` converte direto (para scripts e testes).
