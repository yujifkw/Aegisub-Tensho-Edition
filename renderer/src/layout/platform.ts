/**
 * Regras por plataforma. O motor de layout é o mesmo para todas as visões; o que muda
 * (tamanho do texto padrão, piso das sombras, margens, o que o app ignora) fica aqui,
 * em tabelas de parâmetros e funções puras, nunca em `if (view === ...)` espalhado.
 *
 * Origem das regras:
 *  - `pc`: capturas de desktop/cinema/tela cheia.
 *  - `mweb`: capturas de m.youtube.com em emulação de celular (mweb-portrait/landscape).
 *  - `android` / `ios`: **documentação** (README do YTSubConverter, srv3-format.md do yttml), não captura.
 *    São aproximações; a opacidade exata do fundo preto do Android vem do print do app real (2.14: ~80%).
 */
import type { CaptionEvent, Pen, YttDocument } from '../srv3/types';
import { rgbaCss, type EdgeRules } from './math';
import type { PlatformId, ViewName } from './views';
import { platformOf } from './views';

export interface PlatformRules {
  id: PlatformId;
  /** rótulo para a interface */
  label: string;
  /** `true` quando as regras vêm de documentação, não de captura */
  approximate: boolean;
  /** multiplicador da fonte base no texto sem pen (o padrão do player); PC = 1, mweb = 1,5 */
  defaultTextScale: number;
  /** classe CSS do container que liga o layout da plataforma (captions.css); vazio no PC */
  layoutClass: string;
  /** borda das janelas, em px por lado (mweb: 8); fora das medidas `width`/`height` gravadas */
  windowBorderPx: number;
  /** janelas da coluna esquerda ignoram `ah` e ficam em `left: 2%` (mweb) */
  snapLeftColumn: boolean;
  /** regras das sombras (`et`) */
  edge: EdgeRules;
  /** (apps) tira a sombra/contorno de todo o texto */
  ignoreEdge: boolean;
  /** (apps) texto sempre opaco (`fo` ignorado) */
  ignoreTextOpacity: boolean;
  /** (apps) tamanho `sz` ignorado: tudo na fonte padrão */
  ignoreSize: boolean;
  /** (apps) família `fs` ignorada */
  ignoreFont: boolean;
  /** (apps) `of` (sub/sobrescrito) ignorado */
  ignoreOffset: boolean;
  /** (apps) fundo forçado: cor + opacidade do retângulo preto; `null` mantém `bc`/`bo` do pen */
  forcedBackground: { rgb: [number, number, number]; alpha: number } | null;
  /** (Android) legenda que começa em 0 ms é descartada */
  dropEventsAtZero: boolean;
  /** (Android) pilha de fontes do texto padrão do app (sans geométrica); `null` usa a do YouTube (`fs`) */
  defaultFontStack: string | null;
  /** (Android) o fundo é uma caixa só por linha visual (com as margens laterais), não um retângulo por trecho */
  lineBox: boolean;
  /** (Android) negrito do pen ignorado: o app mostra o texto no peso regular */
  ignoreBold: boolean;
}

/**
 * Fonte do texto padrão do app do YouTube no Android: a YouTube Sans, que é proprietária e não pode ser
 * distribuída. A sans livre (OFL) mais parecida, com o mesmo traço geométrico, é a Montserrat (empacotada).
 */
export const ANDROID_FONT_STACK = 'Montserrat, "YouTube Sans", Roboto, Arial, sans-serif';

/** Sombras do PC: escalam com a fonte base, sem piso. */
export const EDGE_PC: EdgeRules = {
  minUnit: 0,
  hardStep: 1,
  softLayers: () => 3,
};

/**
 * Sombras do mweb (medidas em base 10,3111 e 18,3111): unidades com piso de 1 px
 * (glow 0,64 -> 1 px; chanfro ±0,32 -> ±1 px), degrau da sombra dura de 0,5 px em vez de 1 px
 * e a sombra suave perde camadas em telas pequenas (2 camadas em 10,3 px; 3 em 18,3 px).
 */
export const EDGE_MWEB: EdgeRules = {
  minUnit: 1,
  hardStep: 0.5,
  softLayers: (size) => Math.min(3, Math.floor(size / 8) + 1),
};

const NONE: Omit<PlatformRules, 'id' | 'label' | 'approximate' | 'defaultTextScale' | 'snapLeftColumn' | 'edge' | 'layoutClass' | 'windowBorderPx'> = {
  ignoreEdge: false, ignoreTextOpacity: false, ignoreSize: false, ignoreFont: false, ignoreOffset: false,
  forcedBackground: null, dropEventsAtZero: false, defaultFontStack: null, lineBox: false, ignoreBold: false,
};

export const PLATFORMS: Record<PlatformId, PlatformRules> = {
  pc: { ...NONE, id: 'pc', label: 'PC', approximate: false, defaultTextScale: 1, snapLeftColumn: false, edge: EDGE_PC, layoutClass: '', windowBorderPx: 0 },
  mweb: { ...NONE, id: 'mweb', label: 'Navegador do celular', approximate: false, defaultTextScale: 1.5, snapLeftColumn: true, edge: EDGE_MWEB, layoutClass: 'tensho-mweb', windowBorderPx: 8 },
  // README do YTSubConverter: o Android ignora fo, bc/bo (fundo sempre preto opaco), ec/et, fs, sz, rb, of;
  // legenda em 0 ms pode sumir.
  android: {
    ...NONE, id: 'android', label: 'App Android', approximate: true, defaultTextScale: 1.5, snapLeftColumn: true, edge: EDGE_MWEB, layoutClass: 'tensho-mweb tensho-android', windowBorderPx: 8,
    ignoreEdge: true, ignoreTextOpacity: true, ignoreSize: true, ignoreFont: true, ignoreOffset: true,
    // caixa do app real (print do usuário, 17/12/2026): preto ~80% sobre a cena, cantos arredondados (captions.css)
    forcedBackground: { rgb: [0, 0, 0], alpha: 0.8 }, dropEventsAtZero: true, defaultFontStack: ANDROID_FONT_STACK, lineBox: true, ignoreBold: true,
  },
  // iOS: ignora bc/bo (fundo), ec/et, fs, rb, of; respeita fo e sz.
  ios: {
    ...NONE, id: 'ios', label: 'App iOS', approximate: true, defaultTextScale: 1.5, snapLeftColumn: true, edge: EDGE_MWEB, layoutClass: 'tensho-mweb', windowBorderPx: 8,
    ignoreEdge: true, ignoreFont: true, ignoreOffset: true,
    forcedBackground: { rgb: [0, 0, 0], alpha: 1 },
  },
};

export function platformRules(view: ViewName): PlatformRules {
  return PLATFORMS[platformOf(view)];
}

/**
 * Aplica o que o app nativo ignora a um pen (cópia; o original não muda). No PC e no mweb devolve o próprio pen.
 * Sem pen (texto solto) o fundo forçado também vale. Texto escondido (`fo` 0, como o karaokê nativo do YTT)
 * mantém o fundo transparente nas plataformas que respeitam `fo` (README do YTSubConverter: o karaokê nativo
 * esconde texto e fundo das sílabas não cantadas também no celular).
 */
export function adaptPen(pen: Pen | undefined, r: PlatformRules): Pen | undefined {
  const touches = r.ignoreEdge || r.ignoreTextOpacity || r.ignoreSize || r.ignoreFont || r.ignoreOffset || r.forcedBackground;
  if (!touches) return pen;
  const out: Pen = { ...(pen ?? { id: -1, extra: {} }) };
  const hidden = !r.ignoreTextOpacity && out.fo === 0;
  if (r.ignoreEdge) { delete out.et; delete out.ec; }
  if (r.ignoreTextOpacity) delete out.fo;
  if (r.ignoreSize) delete out.sz;
  if (r.ignoreFont) delete out.fs;
  if (r.ignoreOffset) delete out.of;
  if (r.forcedBackground && !hidden) {
    out.bc = '#' + r.forcedBackground.rgb.map((c) => c.toString(16).padStart(2, '0')).join('');
    out.bo = Math.round(r.forcedBackground.alpha * 255);
  }
  return out;
}

/**
 * Eventos que o app mostra: Android descarta o que começa em 0 ms (o YTSubConverter usa 1 ms
 * justamente por isso). Os demais passam como estão.
 */
export function eventsForPlatform(events: CaptionEvent[], r: PlatformRules): CaptionEvent[] {
  return r.dropEventsAtZero ? events.filter((e) => e.t > 0) : events;
}

/** Fundo do app como CSS (para a janela do preview), útil nos testes. */
export function forcedBackgroundCss(r: PlatformRules): string | null {
  return r.forcedBackground ? rgbaCss(r.forcedBackground.rgb, r.forcedBackground.alpha) : null;
}

// ---- aviso "este YTT pode não aparecer nos apps" ----

export interface EffectLimits {
  /** proporção de eventos de até 1 frame acima da qual avisa */
  shortRatio: number;
  /** quantidade de posições (`<wp>`) distintas acima da qual avisa */
  maxPositions: number;
  /** quantidade de eventos acima da qual avisa, qualquer que seja o tipo */
  maxEvents: number;
}

/** Limites padrão: sem fonte oficial, os números são palpite conservador (parametrizáveis). */
export const DEFAULT_EFFECT_LIMITS: EffectLimits = { shortRatio: 0.5, maxPositions: 60, maxEvents: 2000 };

export interface EffectReport { heavy: boolean; reasons: string[]; shortRatio: number; positions: number; events: number }

/**
 * YTT com uso pesado de `\t`, fades e `\move` (um evento por frame, muitas posições) pode nem
 * aparecer como opção de legenda nos apps. Critério simples e parametrizável.
 */
export function effectReport(doc: YttDocument, fps: number, limits: EffectLimits = DEFAULT_EFFECT_LIMITS): EffectReport {
  const n = doc.events.length;
  const frameMs = 1000 / fps;
  const short = doc.events.filter((e) => e.d <= frameMs * 1.5).length;
  const ratio = n ? short / n : 0;
  const positions = doc.windowPositions.size;
  const reasons: string[] = [];
  if (n >= 20 && ratio > limits.shortRatio) reasons.push(`${Math.round(ratio * 100)}% dos eventos duram 1 frame`);
  if (positions > limits.maxPositions) reasons.push(`${positions} posições distintas`);
  if (n > limits.maxEvents) reasons.push(`${n} eventos`);
  return { heavy: reasons.length > 0, reasons, shortRatio: ratio, positions, events: n };
}
