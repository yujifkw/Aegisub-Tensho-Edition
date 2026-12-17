# Roteiro de captura do gabarito do YouTube

O preview do Tensho Edition é medido contra estas capturas. Vale a pena fazer com calma uma vez só.

## Arquivos

| Arquivo | O que é |
| :--- | :--- |
| `out/calibracao.mp4` | Vídeo de teste 1920x1080, 30 fps, 84 s (gerado por `build.ps1`). |
| `calibracao.ytt` | Legenda já convertida (idêntica à saída do YTSubConverter.exe 1.6.5 com o seu `StyleOptions.xml`). |
| `calibracao.ass` | Fonte da legenda (gerada por `make_ass.py`). |
| `cenas.md` | O que cada cena testa e quando começa. |

Para regerar tudo: `.\reference-kit\build.ps1 -StyleOptions E:\Subs\StyleOptions.xml`

## 1. Subir (você)

1. YouTube Studio → Enviar vídeo → `out/calibracao.mp4`, visibilidade **Não listado**.
2. Legendas → Adicionar idioma (Português) → Enviar arquivo → **Com sincronização** → `calibracao.ytt`.
3. Espere o processamento em HD terminar (até o 1080p aparecer no player).
4. Me mande o link do vídeo.

> O YTT no ar já é a versão com as quebras de linha corrigidas (cenas 9, 19 e 21), e as capturas de PC foram refeitas com ele.
>
> Recapturar tudo: `node spikes/yt-capture/capture.mjs https://youtu.be/9WYMaBFAE_g desktop theater fullscreen user-a user-b user-c`

## 2. Capturas de PC (eu automatizo)

Com o link, eu abro o vídeo no navegador embutido e capturo sozinho, sempre no **meio** de cada cena (`início + 2 s`), pausado e **sem o mouse em cima do player** (o mouse empurra as legendas):

| Pasta | Visão |
| :--- | :--- |
| `captures/desktop/` | Player padrão, janela 1920x1080 |
| `captures/theater/` | Modo cinema (tecla `t`) |
| `captures/fullscreen/` | Tela cheia 1920x1080 |
| `captures/user-a/` | Opções de legenda: fonte Monospaced Sans, 150%, fundo preto 100% |
| `captures/user-b/` | Opções de legenda: texto amarelo, fundo transparente, borda "contorno" |
| `captures/user-c/` | Opções de legenda: tamanho 50%, janela branca 50% |

Extra: a cena 20 também com o mouse sobre o player (`captures/desktop/cena20_hover.png`).

Cada captura sai com o tamanho do player anotado em `captures/<pasta>/meta.json`.

## 3. Capturas de celular (você)

O app não deixa automatizar, então estas são manuais. Celular **na horizontal**, vídeo em tela cheia, legenda em Português ligada:

1. Pause no meio de cada cena (o número da cena aparece no canto direito do vídeo).
2. Print da tela.
3. Salve como `cenaNN.png` (`cena01.png` ... `cena21.png`) em:
   - `captures/android/`
   - `captures/ios/` (se tiver acesso a um iPhone; se não, pule)

Se não der para fazer as 21 cenas, priorize: **1, 2, 3, 5, 8, 9, 10, 11, 12, 19, 20**.

Anote o modelo do celular e a versão do app do YouTube em `captures/android/meta.txt`.
