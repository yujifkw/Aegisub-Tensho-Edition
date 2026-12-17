# renderer

Biblioteca TypeScript que, dado um YTT (srv3), um instante `t` e o tamanho do player, monta o mesmo DOM com os mesmos estilos inline que o player do YouTube monta. A fidelidade é medida contra as capturas reais em `../reference-kit/captures/`.

## Comandos

| Comando | O que faz |
| :--- | :--- |
| `npm test` | testes unitários (parser, matemática de layout, estrutura do DOM) |
| `npm run fidelity` | compara DOM e pixels com as capturas (PC, opções do espectador e celular/mweb); gera `reference-kit/out/fidelity-report.md`, `pixel-report.md` e `diff/` |
| `npm run fidelity:dom` / `fidelity:pixels` | só uma das comparações |
| `npm run build:app` | gera `dist-app/` (página do companion); teste no navegador: `npx vite preview --config vite.app.config.ts --port 4178` + `npx tsx test/e2e/app-views.ts` (screenshots em `reference-kit/out/app-views/`) |
| `npm run dev` | página de preview (`dev/index.html`): escolha um `.mp4` e um `.ytt` |

O teste de fidelidade usa o Edge instalado (`playwright-core`, `channel: 'msedge'`) e o vídeo `reference-kit/out/calibracao.mp4` (gere com `reference-kit/build.ps1`).

## Estrutura

- `src/srv3/` parser do YTT para um modelo tipado
- `src/layout/` `activeEvents`, `renderAt` e as funções puras (`math.ts`, `style.ts`, `settings.ts`)
- `src/layout/views.ts` visões e tamanhos; `src/layout/platform.ts` regras por plataforma (PC, mweb, Android/iOS aproximados, aviso de YTT pesado)
- `src/time/nav.ts` marcas da barra, legenda anterior/próxima, loop e leitura do tempo digitado
- `src/style/captions.css` CSS próprio das legendas
- `src/fonts/` fontes empacotadas (Roboto, Carrois Gothic SC; licenças OFL ao lado)
- `test/unit/` Vitest; `test/fidelity/` Playwright (`user-diff.ts` compara `user-*` com `desktop`)

Use `renderAt(doc, t, container, { width, height, view, displaySettings?, controlsVisible? })`.
As regras de layout descobertas e os desvios do que estava previsto no documento da etapa estão no fim do relatório de fidelidade.
