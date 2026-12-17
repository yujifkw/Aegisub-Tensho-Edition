/** Seção fixa do relatório: regras descobertas, desvios dos "fatos medidos" e causas das falhas. */
export const NOTES = `## Regras descobertas e desvios

### Opções do espectador (user-a/b/c)
Cada opção só preenche o que o pen **não** define (o YTSubConverter grava \`sz\`, \`fc\`, \`fo\`, \`bo\` em todo pen; \`bc\`, \`fs\` e \`et\` só quando não são o padrão):

| Opção | Regra |
| :--- | :--- |
| \`fontFamily\` 1–7 | substitui a família dos segmentos sem \`fs\` (ou \`fs\` 0), inclusive os segmentos de espaço de largura zero; fontes explícitas ficam |
| \`fontSizeIncrement\` | escala = 1 + inc × 0,25 (−2 → 50%, 1 → 125%), **só** em segmentos cujo pen não tem \`sz\` (na prática, o texto solto sem pen) |
| \`color\` / \`textOpacity\` | só quando o pen não tem \`fc\` / \`fo\` (texto solto fica com a cor do espectador) |
| \`background\` / \`backgroundOpacity\` | a cor vale quando o pen não tem \`bc\` (o fundo padrão \`#080808\` vira a cor do espectador, mantendo o alfa do pen); o alfa vale quando não há \`bo\` |
| \`charEdgeStyle\` | sombra \`#222\` com o **alfa do texto do segmento**, em todo segmento cujo pen não tem \`et\`. Só o valor 3 foi confirmado (igual ao glow \`et=3\`); os outros assumem o mesmo código do \`et\` |
| \`windowColor\` / \`windowOpacity\` | **não aparecem no DOM** capturado (user-c): ignorados |
| (hipótese) | com \`fontSizeIncrement\` > 0 (user-a) as janelas da coluna esquerda voltam para \`left: 2%; max-width: 96%\`. Só user-a mostra isso e ele mistura 3 opções: a causa exata não está isolada |

Isto **contradiz** a conclusão do PLAN.md ("só a família da fonte muda"): tamanho, cor, fundo e borda do espectador também mudam o texto solto e os pens sem o atributo correspondente.

### Desvios dos "fatos medidos"
- **Tamanho do pen:** \`font-size = base × (75 + sz/4)%\`, não \`base × sz/100\`. (sz 0 → 75%, 100 → 100%, 300 → 150%, 500 → 200%, 900 → 300%; sz 441 → 185,25%.)
- **Fonte base:** \`Math.round(altura)/22,5\`. 752,203 → 752. Não dá para distinguir \`round\` de \`floor\` com estes dados (a parte fracionária é .203).
- **Largura das janelas da coluna central:** \`Math.round(largura medida) + 1\` px (520,16 → 521; 88,69 → 90; 1283,75 → 1285). A altura das janelas do meio é \`ceil(altura medida)\`; a altura de janela vertical também é \`ceil\` (com o padding de ponta de 0,25 em no topo/embaixo).
- **max-width:** esquerda \`98 − left\`; direita \`right_pct − 2\` (ou seja, \`98 − right\`); centro \`2 × min(left − 2, 98 − left)\`.
- **Sombras:** escalam pela fonte **base** do player, não pela do segmento (user-b, segmento com sz 75). Sombra dura: \`base/32 + k\` com k = 0.. e **camadas = floor(base/16) + 1** (3 em 33,4 e 40,5 px; 4 em 48 px: o documento dizia 3 fixas). Esta contagem foi inferida de 3 pontos.
- **\`ju\`:** 0 = esquerda, 1 = direita, 2 = centro.
- **fs:** 0 e 4 usam a pilha padrão; 7 vira \`Arial, Helvetica, Verdana, "Marcellus SC", sans-serif\` com \`font-variant: small-caps\` (o YouTube **não** usa Carrois Gothic SC na pilha, então a fonte empacotada não é carregada por nenhuma cena).
- **Sub/sobrescrito (\`of\` 0/2):** \`vertical-align: sub|super\` com fonte × 0,8.
- **Ruby (\`rb\` 1/2/4):** os pens do grupo viram UM segmento com \`<ruby style="ruby-position: over; -webkit-ruby-position: before"><span>base</span><rp>(</rp><rt>anotação</rt><rp>)</rp></ruby>\`. Segmentos vizinhos com o mesmo estilo **não** são fundidos.
- **Texto vertical (\`ws\` com \`pd=2\`):** classe \`ytp-vertical-caption\` (sem \`top\`/\`bottom\`), \`writing-mode: vertical-rl; text-orientation: upright\`.

### Visões do celular (m.youtube.com, \`mweb-portrait\` 412x231,75 e \`mweb-landscape\` 915x412)
Capturadas por \`spikes/yt-capture/capture.mjs\` (emulação de celular via CDP, DPR 2,625; paisagem em tela cheia). Regras deduzidas (código em \`src/layout/platform.ts\` e \`src/style/captions.css\`):

| Regra | Valor no mweb |
| :--- | :--- |
| Fonte base | a mesma do PC: \`Math.round(altura)/22,5\` (232/22,5 = 10,3111 em retrato; 412/22,5 = 18,3111 em paisagem) |
| Texto sem pen (padrão do player) | **1,5x** a fonte base (15,4667 / 27,4667 px); pens com \`sz\` seguem \`75 + sz/4\` por cento como no PC |
| Janela | \`.ytp-modern-caption.ytp-mweb-player .caption-window\`: **borda de 8 px** (cor da janela do espectador, transparente por padrão), \`border-radius: 4px\`, **\`font-weight: 500\`** (Roboto Medium, mais larga que a regular) |
| Container | \`width: calc(100% - 48px)\` (os % de \`left\`/\`top\`/\`max-width\` são sobre ele) |
| Margens | janela de baixo \`margin-bottom: 16px\`; a de cima \`0\` (controles escondidos) |
| \`width\`/\`height\` gravados | do **conteúdo** (sem os 2 x 8 px de borda): \`round(medido) + 1\`, igual ao PC |
| Coluna esquerda | \`left: 2%\` sempre, qualquer \`ah\` (e \`max-width: 96%\`); centro e direita seguem as fórmulas do PC |
| Sombras | piso de **1 px** nas unidades: glow \`0 0 max(1, base/16)\` x5; chanfro \`±max(1, base/32)\`; sombra dura: \`floor(base/16)+1\` camadas com degrau de **0,5 px** (PC: 1 px), primeira \`max(1, base/32)\`; sombra suave: offset \`max(1, base/16)\`, blur \`max(1, 3·base/32) + k·base/32\` com **2 camadas** em 10,3 px e 3 em 18,3 px (PC: sempre 3) |
| \`border-radius\` dos segmentos | sempre \`0px\`, igual ao PC (o comparador já ignora) |
| Janelas | ganham \`tabindex\`, \`draggable\`, \`touch-action: none\` (o espectador pode arrastar): ignorado |

Os números das sombras suave/dura vêm de **dois tamanhos de fonte** (10,3 e 18,3 px): o degrau de 0,5 px e a contagem de camadas são inferências, não fórmulas confirmadas.

**Ruído de captura:** o player grava \`width\` medindo o texto no momento em que cria a janela. Em duas das três capturas do retrato os widths vieram 1 px maiores que a largura natural do texto (provável fonte ainda carregando); na terceira (a que está em \`captures/mweb-portrait\`, com \`natural\` no \`meta.json\`) \`style.width = round(largura natural) + 1\` em todas as janelas de uma linha. As falhas restantes (cena06, cena17) são texto negrito/itálico e texto vertical, que também falham ou oscilam no PC.

### Visões App Android / App iOS (aproximadas)
Não há captura: vêm da documentação (README do YTSubConverter, seção Limitations; \`srv3-format.md\` do yttml). Layout do \`mweb-landscape\`; o resto são regras por plataforma em \`src/layout/platform.ts\`. O **fundo preto opaco** é hipótese (README: "black rectangle"). Limites do aviso "este YTT pode não aparecer nos apps" também são palpite parametrizável.

### Cenas que ainda falham no DOM
- **cena06 em todas as visões sem fonte do espectador (desktop, theater, fullscreen, user-b, user-c):** a terceira janela (negrito + itálico) tem \`width\` ~30 px maior no YouTube. A conta bate exatamente com a largura do texto em **Arial** bold italic: o YouTube mediu a janela antes de a variante Roboto Bold Italic terminar de carregar (a tela mostra Roboto depois). É um artefato de carregamento da fonte do player, não uma regra de layout; o renderer mede com a fonte carregada. Em user-a passa porque a família do espectador cobre o texto.
- \`cena20_hover\` (legendas deslocadas ao passar o mouse) não é comparada nesta etapa.
`;
