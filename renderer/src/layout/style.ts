/** Estilo inline de um segmento (`span.ytp-caption-segment`) como mapa propriedade -> valor. Função pura. */
import type { Pen } from '../srv3/types';
import {
  OFFSET_SCALE, backgroundCss, edgeShadow, fontFamilyCss, fontVariantCss, px,
  segmentFontSize, textColorCss, verticalAlignOf,
} from './math';
import { USER_EDGE_COLOR, userFontScale, type DisplaySettings } from './settings';
import { PLATFORMS, adaptPen, type PlatformRules } from './platform';

export function segmentStyle(
  rawPen: Pen | undefined, base: number, ds?: DisplaySettings | null, rules: PlatformRules = PLATFORMS.pc,
): Record<string, string> {
  // o que o app nativo ignora some do pen antes de tudo (no PC e no mweb não muda nada)
  const pen = adaptPen(rawPen, rules);
  const va = verticalAlignOf(pen?.of);
  // opções do espectador: só preenchem o que o pen não define (ver settings.ts)
  const userScale = ds && pen?.sz === undefined ? userFontScale(ds.fontSizeIncrement) : 1;
  // texto sem tamanho próprio usa o padrão da plataforma (PC 1x, mweb 1,5x)
  const defaultScale = pen?.sz === undefined ? rules.defaultTextScale : 1;
  const size = segmentFontSize(base, pen?.sz) * defaultScale * userScale * (va ? OFFSET_SCALE : 1);

  const textPen: Pen | undefined = ds && (pen?.fc === undefined || pen?.fo === undefined)
    ? { ...(pen ?? { id: -1, extra: {} }),
        fc: pen?.fc ?? ds.color, fo: pen?.fo ?? (ds.textOpacity === undefined ? undefined : Math.round(ds.textOpacity * 255)) }
    : pen;
  const bgPen: Pen | undefined = ds && (pen?.bc === undefined || pen?.bo === undefined)
    ? { ...(textPen ?? { id: -1, extra: {} }),
        bc: pen?.bc ?? ds.background,
        bo: pen?.bo ?? (ds.backgroundOpacity === undefined ? undefined : Math.round(ds.backgroundOpacity * 255)) }
    : textPen;

  const props: Record<string, string> = {
    display: 'inline-block',
    'white-space': 'pre-wrap',
    background: backgroundCss(bgPen),
    'font-size': px(size),
    color: textColorCss(bgPen),
  };
  props['fill'] = props['color'];
  // as sombras escalam pela fonte base do player, não pela do segmento (visto em user-b com sz=75)
  let shadow = edgeShadow(pen?.et, pen?.ec, base, 1, rules.edge);
  if (!shadow && ds?.charEdgeStyle && !pen?.et) {
    const fo = bgPen?.fo === undefined ? 255 : bgPen.fo;
    shadow = edgeShadow(ds.charEdgeStyle, USER_EDGE_COLOR, base, fo / 255, rules.edge);
  }
  if (shadow) props['text-shadow'] = shadow;
  const fs = ds?.fontFamily && !pen?.fs ? ds.fontFamily : pen?.fs;
  props['font-family'] = rules.defaultFontStack && !fs ? rules.defaultFontStack : fontFamilyCss(fs);
  const variant = fontVariantCss(fs);
  if (variant) props['font-variant'] = variant;
  if (pen?.b && !rules.ignoreBold) props['font-weight'] = 'bold';
  if (pen?.i) props['font-style'] = 'italic';
  if (pen?.u) props['text-decoration'] = 'underline';
  if (va) props['vertical-align'] = va;
  return props;
}

export function styleString(props: Record<string, string>): string {
  return Object.entries(props).map(([k, v]) => `${k}: ${v};`).join(' ');
}

/** Nó dentro de um segmento: texto puro ou um grupo ruby (base + anotação). */
export type SegNode =
  | { kind: 'text'; text: string }
  | { kind: 'ruby'; base: string; open: string; rt: string; close: string };

export interface StyledPiece {
  text: string;
  /** `rb` do pen: 1 base, 2 parênteses (`<rp>`), 4 anotação (`<rt>`) */
  rb?: number;
  style: Record<string, string>;
}

export interface SegmentSpec { nodes: SegNode[]; style: Record<string, string> }

/**
 * Converte os pedaços de uma linha em segmentos do player. Pedaços com `rb` consecutivos
 * (base, "(", anotação, ")") viram UM segmento com `<ruby>` por grupo; os demais ficam um a um.
 */
export function buildSegments(pieces: StyledPiece[]): SegmentSpec[] {
  const out: SegmentSpec[] = [];
  let run: SegmentSpec | null = null;
  let group: { base: string; open: string; rt: string; close: string; step: number } | null = null;

  const flushGroup = () => {
    if (group && run) {
      if (group.rt === '' && group.open === '' && group.close === '') run.nodes.push({ kind: 'text', text: group.base });
      else run.nodes.push({ kind: 'ruby', base: group.base, open: group.open, rt: group.rt, close: group.close });
    }
    group = null;
  };

  for (const p of pieces) {
    if (!p.rb) {
      flushGroup();
      run = null;
      out.push({ nodes: [{ kind: 'text', text: p.text }], style: p.style });
      continue;
    }
    if (!run) { run = { nodes: [], style: p.style }; out.push(run); }
    if (p.rb === 1) {
      flushGroup();
      group = { base: p.text, open: '', rt: '', close: '', step: 1 };
    } else if (group) {
      if (p.rb === 2 && group.step === 1) { group.open = p.text; group.step = 2; }
      else if (p.rb === 4) { group.rt = p.text; group.step = 3; }
      else if (p.rb === 2) { group.close = p.text; flushGroup(); }
    }
  }
  flushGroup();
  return out;
}
