/**
 * Opções de legenda do espectador (menu "Opções" do YouTube), aplicadas por cima do YTT.
 *
 * Regras deduzidas das capturas user-a/b/c (cada opção só preenche o que o pen NÃO define):
 *  - `fontFamily` (1–7): vale para segmentos sem família (`fs` ausente ou 0). O YTSubConverter
 *    grava `fs` explícito só nas fontes não padrão, então Courier, Times etc. ficam.
 *  - `fontSizeIncrement` (-2..4): escala = 1 + inc × 0,25, só em segmentos sem `sz`
 *    (o YTSubConverter grava `sz` em todo pen, então só o texto solto sem pen muda).
 *  - `color` / `textOpacity`: só quando o pen não tem `fc` / `fo`.
 *  - `background` / `backgroundOpacity`: só quando o pen não tem `bc` / `bo`
 *    (o YTSubConverter grava `bo` mas não `bc` no fundo padrão: a cor do espectador vale, o alfa não).
 *  - `charEdgeStyle`: sombra com a cor #222 e o alfa do texto do segmento, só em pens sem `et`.
 *    Só o valor 3 foi confirmado (idêntico ao glow `et=3`); os demais assumem o mesmo código do `et`.
 *  - `windowColor` / `windowOpacity`: não alteram o DOM capturado (user-c); ignorados.
 *  - Hipótese (só vista em user-a, misturada com outras opções): com `fontSizeIncrement` > 0 as
 *    janelas da coluna esquerda voltam para `left: 2%` / `max-width: 96%`.
 */
export interface DisplaySettings {
  /** 1–7, na ordem do menu do player */
  fontFamily?: number;
  fontSizeIncrement?: number;
  color?: string;
  textOpacity?: number;
  background?: string;
  backgroundOpacity?: number;
  windowColor?: string;
  windowOpacity?: number;
  charEdgeStyle?: number;
}

/** Escala de fonte do espectador: -2 -> 50%, -1 -> 75%, 0 -> 100%, 1 -> 125%... */
export function userFontScale(inc: number | undefined): number {
  return 1 + (inc ?? 0) * 0.25;
}

/** Cor padrão da sombra do espectador. */
export const USER_EDGE_COLOR = '#222222';

export function snapLeftToEdge(ds: DisplaySettings | null | undefined): boolean {
  return !!ds && (ds.fontSizeIncrement ?? 0) > 0;
}
