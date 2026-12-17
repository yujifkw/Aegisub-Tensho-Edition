/** Modelo tipado de um YTT (formato srv3 do YouTube). */

/** Atributos que o parser não conhece ficam em `extra`, sem quebrar. */
export type Extra = Record<string, string>;

/** `<pen>`: estilo de caractere. Todos os campos são opcionais; o padrão está em `DEFAULT_PEN`. */
export interface Pen {
  id: number;
  /** família de fonte 0–7 */
  fs?: number;
  /** tamanho: 100 = padrão, 0 = 75%, 500 = 200%... (ver `fontScale`) */
  sz?: number;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  /** cor do texto "#RRGGBB" */
  fc?: string;
  /** opacidade do texto 0–255 */
  fo?: number;
  /** cor do fundo "#RRGGBB" */
  bc?: string;
  /** opacidade do fundo 0–255 */
  bo?: number;
  /** tipo de borda (et): 1 sombra dura, 2 chanfro, 3 glow, 4 sombra suave */
  et?: number;
  /** cor da borda "#RRGGBB" */
  ec?: string;
  /** offset: 0 subscrito, 1 normal, 2 sobrescrito */
  of?: number;
  /** ruby: 1 base, 2 texto de cima, 4 parênteses... */
  rb?: number;
  /** combinação horizontal em texto vertical (tate-chu-yoko) */
  hg?: number;
  extra: Extra;
}

/** `<ws>`: estilo de janela. */
export interface WindowStyle {
  id: number;
  /** justificação: 0 esquerda, 1 direita, 2 centro */
  ju?: number;
  /** direção de impressão: 0 horizontal, 2 vertical... */
  pd?: number;
  /** direção da rolagem de linhas */
  sd?: number;
  /** modo de efeito da janela */
  wfo?: number;
  extra: Extra;
}

/** `<wp>`: posição de janela. */
export interface WindowPosition {
  id: number;
  /** ponto de âncora 0–8 (linhas de cima para baixo, colunas esquerda/centro/direita) */
  ap?: number;
  /** posição horizontal 0–100 */
  ah?: number;
  /** posição vertical 0–100 */
  av?: number;
  extra: Extra;
}

export interface Segment {
  /** id do pen (`p` da tag `<s>`); ausente = pen padrão */
  p?: number;
  text: string;
  /** deslocamento em ms dentro do evento (`t` do `<s>`) */
  t?: number;
  extra: Extra;
}

export interface CaptionEvent {
  /** início em ms */
  t: number;
  /** duração em ms */
  d: number;
  /** pen do texto solto do evento (`p` do `<p>`) */
  p?: number;
  wp?: number;
  ws?: number;
  segments: Segment[];
  extra: Extra;
}

export interface YttDocument {
  pens: Map<number, Pen>;
  windowStyles: Map<number, WindowStyle>;
  windowPositions: Map<number, WindowPosition>;
  events: CaptionEvent[];
}
