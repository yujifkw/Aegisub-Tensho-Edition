/**
 * Funções puras do motor de layout. Nada aqui toca o DOM: tudo é testável em Node.
 * As regras foram deduzidas das capturas reais em reference-kit/captures/.
 */
import type { Pen } from '../srv3/types';

/** Altura do player ÷ 22,5 (16 px por 360 px). Usa a altura inteira (752,203 -> 752). */
export function baseFontSize(playerHeight: number): number {
  return Math.round(playerHeight) / 22.5;
}

/**
 * Escala do tamanho do pen, em %: `sz` 100 = 100%, 0 = 75%, 300 = 150%, 500 = 200%, 900 = 300%.
 * (Medido nas capturas: cada 100 de `sz` vale 25 pontos percentuais; não é linear a partir do zero.)
 */
export function fontScalePercent(sz: number | undefined): number {
  const v = sz === undefined ? 100 : sz;
  return 75 + v / 4;
}

export function segmentFontSize(base: number, sz: number | undefined): number {
  return (base * fontScalePercent(sz)) / 100;
}

/** `ah`/`av` do `<wp>` (0–100) -> percentual do player: 2 + v × 0,96. */
export function posPercent(v: number): number {
  return 2 + v * 0.96;
}

/** Arredonda para até 4 casas e devolve o número (sem zeros à toa). */
export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function pct(n: number): string {
  return `${round4(n)}%`;
}
export function px(n: number): string {
  return `${round4(n)}px`;
}

export type Row = 'top' | 'middle' | 'bottom';
export type Col = 'left' | 'center' | 'right';

/** Ponto de âncora `ap` 0–8: linhas de cima para baixo, colunas esquerda/centro/direita. */
export function anchorOf(ap: number | undefined): { row: Row; col: Col } {
  const a = ap === undefined || ap < 0 || ap > 8 ? 7 : Math.floor(ap);
  const row: Row = a < 3 ? 'top' : a < 6 ? 'middle' : 'bottom';
  const col: Col = a % 3 === 0 ? 'left' : a % 3 === 1 ? 'center' : 'right';
  return { row, col };
}

export interface WindowBox {
  row: Row;
  col: Col;
  /** classes extra além de `caption-window` */
  classes: string[];
  /** propriedades CSS de posição (sem width/height/margens medidas) */
  style: Record<string, string>;
  /** percentuais base, úteis para as margens medidas */
  h: number;
  v: number;
}

/** Posição CSS de uma janela a partir de `ap`/`ah`/`av`. */
export function windowBox(
  ap: number | undefined, ah: number | undefined, av: number | undefined, snapLeftToEdge = false,
): WindowBox {
  const { row, col } = anchorOf(ap);
  // com `snapLeftToEdge` (opções do espectador) janelas da coluna esquerda ignoram `ah`
  const h = posPercent(snapLeftToEdge && anchorOf(ap).col === 'left' ? 0 : (ah ?? 0));
  const v = posPercent(av ?? 0);
  const style: Record<string, string> = {};
  const classes: string[] = [];

  if (row === 'top') { classes.push('ytp-caption-window-top'); style['top'] = pct(v); }
  else if (row === 'bottom') { classes.push('ytp-caption-window-bottom'); style['bottom'] = pct(100 - v); }
  else { style['top'] = pct(v); }

  if (col === 'left') { style['left'] = pct(h); style['max-width'] = pct(98 - h); }
  else if (col === 'right') { style['right'] = pct(100 - h); style['max-width'] = pct(h - 2); }
  else { style['left'] = pct(h); style['max-width'] = pct(2 * Math.min(h - 2, 98 - h)); }

  return { row, col, classes, style, h, v };
}

/** `ju` do `<ws>`: 0 esquerda, 1 direita, 2 centro. */
export function textAlignOf(ju: number | undefined): 'left' | 'right' | 'center' {
  return ju === 0 ? 'left' : ju === 1 ? 'right' : 'center';
}

export function parseHex(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex) return fallback;
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const s = /^#?([0-9a-fA-F]{3})$/.exec(hex.trim());
  if (s) {
    const c = s[1];
    return [parseInt(c[0] + c[0], 16), parseInt(c[1] + c[1], 16), parseInt(c[2] + c[2], 16)];
  }
  return fallback;
}

/** rgb(...) quando opaco, rgba(...) com alpha de até 3 casas caso contrário (como o Chrome serializa). */
export function rgbaCss(rgb: [number, number, number], alpha: number): string {
  const a = Math.min(1, Math.max(0, alpha));
  const [r, g, b] = rgb;
  if (a >= 1) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`;
}

export const DEFAULT_TEXT_RGB: [number, number, number] = [255, 255, 255];
export const DEFAULT_BG_RGB: [number, number, number] = [8, 8, 8];
/** Fundo padrão do player: rgba(8,8,8,0.75). */
export const DEFAULT_BG_ALPHA = 0.75;

export function textColorCss(pen: Pen | undefined): string {
  const rgb = parseHex(pen?.fc, DEFAULT_TEXT_RGB);
  const fo = pen?.fo === undefined ? 255 : pen.fo;
  return rgbaCss(rgb, fo / 255);
}

export function backgroundCss(pen: Pen | undefined): string {
  const rgb = parseHex(pen?.bc, DEFAULT_BG_RGB);
  const alpha = pen?.bo === undefined ? DEFAULT_BG_ALPHA : pen.bo / 255;
  return rgbaCss(rgb, alpha);
}

/** Parâmetros das sombras que mudam por plataforma (ver `platform.ts`). */
export interface EdgeRules {
  /** piso, em px, das unidades base (offset do chanfro, raio do glow...): 0 = sem piso */
  minUnit: number;
  /** degrau entre as camadas da sombra dura, em px */
  hardStep: number;
  /** quantidade de camadas da sombra suave para a fonte base `size` */
  softLayers: (size: number) => number;
}

const EDGE_DEFAULT: EdgeRules = { minUnit: 0, hardStep: 1, softLayers: () => 3 };

/**
 * `text-shadow` de uma borda `et`/`ec`. `size` é a fonte BASE do player (as sombras não
 * escalam pelo `sz` do segmento).
 *   1 = sombra dura, 2 = chanfro, 3 = glow, 4 = sombra suave.
 * Com `rules` do PC (padrão) tudo escala com `size`; no mweb há piso de 1 px nas unidades.
 */
export function edgeShadow(
  et: number | undefined, ec: string | undefined, size: number, alpha = 1, rules: EdgeRules = EDGE_DEFAULT,
): string | undefined {
  if (!et) return undefined;
  const c = rgbaCss(parseHex(ec, [0, 0, 0]), alpha);
  const n = (v: number) => px(v);
  const floor = (v: number) => Math.max(rules.minUnit, v);
  switch (et) {
    case 1: {
      // camadas = floor(size/16) + 1 (3 camadas em 33,4 e 40,5 px; 4 em 48 px; 1 em 10,3 px)
      const o = floor(size / 32);
      const layers = Math.floor(size / 16) + 1;
      return Array.from({ length: layers }, (_, k) => `${c} ${n(o + k * rules.hardStep)} ${n(o + k * rules.hardStep)}`).join(', ');
    }
    case 2: {
      const o = floor(size / 32);
      return `${c} ${n(o)} ${n(o)}, ${c} ${n(-o)} ${n(-o)}`;
    }
    case 3: {
      const b = floor(size / 16);
      return Array.from({ length: 5 }, () => `${c} 0px 0px ${n(b)}`).join(', ');
    }
    case 4: {
      const o = floor(size / 16);
      const first = floor((size * 3) / 32);
      const layers = rules.softLayers(size);
      return Array.from({ length: layers }, (_, k) => `${c} ${n(o)} ${n(o)} ${n(first + (k * size) / 32)}`).join(', ');
    }
    default: return undefined;
  }
}

/** Famílias de fonte do YouTube (`fs` 0–7), copiadas das strings reais das capturas. */
export const FONT_STACKS: Record<number, string> = {
  0: '"YouTube Noto", Roboto, Arial, Helvetica, Verdana, "PT Sans Caption", sans-serif',
  1: '"Courier New", Courier, "Nimbus Mono L", "Cutive Mono", serif-monospace, monospace',
  2: '"Times New Roman", Times, Georgia, Cambria, "PT Serif Caption", serif',
  3: '"Deja Vu Sans Mono", "Lucida Console", Monaco, Consolas, "PT Mono", sans-serif-monospace, monospace',
  4: '"YouTube Noto", Roboto, Arial, Helvetica, Verdana, "PT Sans Caption", sans-serif',
  5: '"Comic Sans MS", Impact, Handlee, fantasy',
  6: '"Monotype Corsiva", "URW Chancery L", "Apple Chancery", "Dancing Script", cursive',
  7: 'Arial, Helvetica, Verdana, "Marcellus SC", sans-serif',
};

export function fontFamilyCss(fs: number | undefined): string {
  return FONT_STACKS[fs ?? 0] ?? FONT_STACKS[0];
}

/** `fs` 7 (Carrois Gothic SC) é pedido ao YouTube como small-caps. */
export function fontVariantCss(fs: number | undefined): string | undefined {
  return fs === 7 ? 'small-caps' : undefined;
}

/** Escala do texto sub/sobrescrito (`of` 0 ou 2). */
export const OFFSET_SCALE = 0.8;

/** `of` do pen: 0 subscrito, 1 normal, 2 sobrescrito. */
export function verticalAlignOf(of: number | undefined): 'sub' | 'super' | undefined {
  return of === 0 ? 'sub' : of === 2 ? 'super' : undefined;
}
