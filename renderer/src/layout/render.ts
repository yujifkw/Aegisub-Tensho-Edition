import type { CaptionEvent, Pen, YttDocument } from '../srv3/types';
import { snapLeftToEdge } from './settings';
import { eventsForPlatform, platformRules, type PlatformRules } from './platform';
import { baseFontSize, px, round4, textAlignOf, windowBox } from './math';
import { buildSegments, segmentStyle, styleString, type SegNode, type StyledPiece } from './style';

import type { DisplaySettings } from './settings';
export type { DisplaySettings } from './settings';

export type { ViewName } from './views';
import type { ViewName } from './views';

export interface RenderOptions {
  /** tamanho do player (px) */
  width: number;
  height: number;
  view: ViewName;
  displaySettings?: DisplaySettings | null;
  /** controles do player visíveis (margens extras); desligado por padrão */
  controlsVisible?: boolean;
}

/** Eventos ativos em `t` (segundos): `t0 <= t < t0 + d`. Mantém a ordem do arquivo. */
export function activeEvents(doc: YttDocument, t: number): CaptionEvent[] {
  const ms = t * 1000;
  return doc.events.filter((e) => e.t <= ms && ms < e.t + e.d);
}

type Line = { text: string; pen: Pen | undefined }[];

/** Divide os segmentos de um evento em linhas (`\n` quebra linha). */
export function splitLines(doc: YttDocument, ev: CaptionEvent): Line[] {
  const lines: Line[] = [[]];
  for (const seg of ev.segments) {
    const penId = seg.p ?? ev.p;
    const pen = penId === undefined ? undefined : doc.pens.get(penId);
    const parts = seg.text.split('\n');
    parts.forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part !== '') lines[lines.length - 1].push({ text: part, pen });
    });
  }
  return lines.filter((l, i) => l.length > 0 || i === 0);
}

function appendNode(d: Document, seg: HTMLElement, n: SegNode): void {
  if (n.kind === 'text') { seg.append(d.createTextNode(n.text)); return; }
  const ruby = d.createElement('ruby');
  ruby.setAttribute('style', 'ruby-position: over; -webkit-ruby-position: before;');
  const base = d.createElement('span');
  base.textContent = n.base;
  const rp1 = d.createElement('rp'); rp1.textContent = n.open;
  const rt = d.createElement('rt'); rt.textContent = n.rt;
  const rp2 = d.createElement('rp'); rp2.textContent = n.close;
  ruby.append(base, rp1, rt, rp2);
  seg.append(ruby);
}

/** Propriedades de cada janela (mantidas em JS para não depender da reserialização do CSSOM). */
interface WindowInfo { el: HTMLElement; props: Record<string, string>; row: string; col: string; vertical: boolean }

function buildWindow(
  doc: YttDocument, ev: CaptionEvent, d: Document, base: number, idx: number, ds: DisplaySettings | null | undefined,
  rules: PlatformRules,
): WindowInfo {
  const wp = ev.wp === undefined ? undefined : doc.windowPositions.get(ev.wp);
  const ws = ev.ws === undefined ? undefined : doc.windowStyles.get(ev.ws);
  const box = windowBox(wp?.ap, wp?.ah, wp?.av, snapLeftToEdge(ds) || rules.snapLeftColumn);
  const vertical = ws?.pd === 2;

  const win = d.createElement('div');
  win.className = ['caption-window', ...(vertical ? ['ytp-vertical-caption'] : []), ...box.classes].join(' ');
  win.id = `caption-window-_${idx}`;
  win.setAttribute('dir', 'ltr');

  const textSpan = d.createElement('span');
  textSpan.className = 'captions-text';
  textSpan.setAttribute('style', styleString({ 'overflow-wrap': 'normal', display: 'block' }));
  for (const line of splitLines(doc, ev)) {
    const lineEl = d.createElement('span');
    lineEl.className = 'caption-visual-line';
    lineEl.setAttribute('style', 'display: block;');
    const pieces: StyledPiece[] = line.map((s) => ({ text: s.text, rb: s.pen?.rb, style: segmentStyle(s.pen, base, ds, rules) }));
    const specs = buildSegments(pieces);
    // Android: uma caixa só por linha visual. O fundo (e o respiro lateral) sai dos trechos e vai para a linha,
    // assim não há divisões nem faixa mais escura onde dois trechos se encostam.
    const boxed = rules.lineBox && !vertical && specs.length > 0;
    if (boxed) {
      const first = specs[0].style;
      const fsPx = parseFloat(first['font-size'] ?? '') || base;
      const align = textAlignOf(ws?.ju);
      const edge = align === 'center' ? 'margin-left: auto; margin-right: auto;' : align === 'right' ? 'margin-left: auto;' : '';
      lineEl.setAttribute('style', `display: block; width: fit-content; ${edge} background: ${first['background']}; ` +
        `padding: 0 ${round4(fsPx * 0.75)}px; border-radius: ${round4(fsPx * 0.18)}px;`);
    }
    for (const spec of specs) {
      const seg = d.createElement('span');
      seg.className = 'ytp-caption-segment';
      if (boxed) spec.style = { ...spec.style, background: 'none' };
      seg.setAttribute('style', styleString(spec.style));
      for (const n of spec.nodes) appendNode(d, seg, n);
      lineEl.appendChild(seg);
    }
    textSpan.appendChild(lineEl);
  }
  win.appendChild(textSpan);

  const props: Record<string, string> = {};
  if (vertical) {
    props['-webkit-writing-mode'] = 'vertical-rl';
    props['writing-mode'] = 'vertical-rl';
    props['text-orientation'] = 'upright';
  }
  props['text-align'] = textAlignOf(ws?.ju);
  Object.assign(props, box.style);
  return { el: win, props, row: box.row, col: box.col, vertical };
}

/** Mede e grava `width`/`height`/margens como o player faz (ele mede o texto e grava em px). */
function measureWindow(w: WindowInfo, scale: number, borderPx: number): void {
  // `width`/`height` gravados são do conteúdo: a borda da janela (mweb: 2 x 8 px) fica de fora
  const border = 2 * borderPx;
  const { el, props } = w;
  const needWidth = w.col === 'center';
  const needHeight = w.row === 'middle';
  const final = { ...props };

  if (needWidth) {
    // mede a largura natural com `left: 0` para a janela não ser espremida pela posição
    el.setAttribute('style', styleString({ ...props, left: '0px' }));
    // o player grava a largura arredondada + 1 px (medido: 520,16 -> 521; 88,69 -> 90; 1283,75 -> 1285)
    const wd = Math.round(el.getBoundingClientRect().width / scale - border) + 1;
    final['width'] = px(wd);
    final['margin-left'] = px(-wd / 2);
  }
  if (needHeight) {
    el.setAttribute('style', styleString({ ...final, ...(w.vertical ? { top: '0px' } : {}) }));
    const h = Math.ceil(el.getBoundingClientRect().height / scale - border - 1e-6);
    final['height'] = px(h);
    final['margin-top'] = px(-round4(h / 2));
  }
  el.setAttribute('style', styleString(final));
}

/**
 * Monta no `container` o mesmo DOM que o player do YouTube monta para o instante `t` (segundos).
 * O container precisa ter o tamanho do player (`opts.width/height` mandam na fonte base).
 * Devolve o `div.ytp-caption-window-container`.
 */
export function renderAt(doc: YttDocument, t: number, container: HTMLElement, opts: RenderOptions): HTMLElement {
  const d = container.ownerDocument;
  const base = baseFontSize(opts.height);
  const root = d.createElement('div');
  const rulesForClass = platformRules(opts.view);
  root.className = 'ytp-caption-window-container' + (rulesForClass.layoutClass ? ` ${rulesForClass.layoutClass}` : '') + (opts.controlsVisible ? ' tensho-controls-visible' : '');
  root.id = 'ytp-caption-window-container';

  container.replaceChildren(root);
  const rules = platformRules(opts.view);
  const events = eventsForPlatform(activeEvents(doc, t), rules);
  const wins = events.map((ev, i) => buildWindow(doc, ev, d, base, i, opts.displaySettings, rules));
  for (const w of wins) {
    w.el.setAttribute('style', styleString(w.props));
    root.appendChild(w.el);
  }
  // getBoundingClientRect já vem multiplicado pelo transform: scale() dos ancestrais (o companion
  // encolhe o player para caber na janela); as medidas têm de ser no tamanho real do player.
  const rw = container.getBoundingClientRect().width;
  const ratio = rw > 0 && opts.width > 0 ? rw / opts.width : 1;
  const scale = Math.abs(ratio - 1) < 1e-4 ? 1 : ratio;
  for (const w of wins) measureWindow(w, scale, rules.windowBorderPx);
  return root;
}
