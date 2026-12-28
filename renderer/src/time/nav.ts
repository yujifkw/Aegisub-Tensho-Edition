/**
 * Navegação no tempo do preview: marcas da barra, "legenda anterior/próxima", loop da linha atual
 * e leitura do tempo digitado. Tudo função pura sobre o YTT (tempos em segundos, salvo `Ms`).
 */
import type { CaptionEvent, YttDocument } from '../srv3/types';

export const DEFAULT_FPS = 30000 / 1001;

/** Distância mínima (em frames) entre o instante atual e o início alvo no salto entre legendas. */
export const MIN_JUMP_FRAMES = 2;

export interface Marker { startMs: number; endMs: number; count: number }

/** Início de cada evento, em ms, sem repetição e em ordem. */
export function eventStarts(doc: YttDocument): number[] {
  return [...new Set(doc.events.map((e) => e.t))].sort((a, b) => a - b);
}

/**
 * Marcas da barra de progresso: um traço por evento; eventos de até 1 frame (KaraFX, fades por frame)
 * que ficam a menos de `groupFrames` frames um do outro viram um traço só.
 */
export function markers(doc: YttDocument, fps = DEFAULT_FPS, groupFrames = 2): Marker[] {
  const frameMs = 1000 / fps;
  const out: Marker[] = [];
  const evs = [...doc.events].sort((a, b) => a.t - b.t);
  let last: Marker | null = null;
  let lastShort = false;
  for (const e of evs) {
    const short = e.d <= frameMs * 1.5;
    if (last && short && lastShort && e.t - last.endMs <= frameMs * groupFrames) {
      last.endMs = Math.max(last.endMs, e.t + e.d);
      last.count++;
      continue;
    }
    if (last && !short && !lastShort && e.t === last.startMs && e.d === last.endMs - last.startMs) {
      last.count++;
      continue;
    }
    last = { startMs: e.t, endMs: e.t + e.d, count: 1 };
    lastShort = short;
    out.push(last);
  }
  return out;
}

/**
 * Próximo início de legenda depois de `tSec`, ignorando inícios a menos de `MIN_JUMP_FRAMES` frames
 * do instante atual (o KaraFX gera um evento por frame e travaria o salto). `null` se não houver.
 */
export function nextSubtitleStart(doc: YttDocument, tSec: number, fps = DEFAULT_FPS): number | null {
  const min = tSec * 1000 + (MIN_JUMP_FRAMES * 1000) / fps;
  for (const s of eventStarts(doc)) if (s >= min - 1e-6) return s / 1000;
  return null;
}

/** Início de legenda anterior ao instante atual (mesma regra de distância mínima). */
export function prevSubtitleStart(doc: YttDocument, tSec: number, fps = DEFAULT_FPS): number | null {
  const max = tSec * 1000 - (MIN_JUMP_FRAMES * 1000) / fps;
  const starts = eventStarts(doc);
  for (let i = starts.length - 1; i >= 0; i--) if (starts[i] <= max + 1e-6) return starts[i] / 1000;
  return null;
}

/**
 * Linha sob o cursor para o loop: o evento ativo que dura mais de um frame e começa por último
 * (a legenda "de verdade", não o efeito de 1 frame). Sem nenhum, o último evento ativo.
 */
export function currentLine(doc: YttDocument, tSec: number, fps = DEFAULT_FPS): { start: number; end: number } | null {
  const ms = tSec * 1000;
  const active = doc.events.filter((e) => e.t <= ms + 1e-6 && ms < e.t + e.d);
  if (!active.length) return null;
  const frameMs = 1000 / fps;
  const real = active.filter((e) => e.d > frameMs * 1.5);
  const pick: CaptionEvent = (real.length ? real : active).reduce((a, b) => (b.t >= a.t ? b : a));
  return { start: pick.t / 1000, end: (pick.t + pick.d) / 1000 };
}

export function fmtClock(t: number): string {
  const sign = t < 0 ? '-' : '';
  const v = Math.abs(t);
  const m = Math.floor(v / 60);
  const s = v - m * 60;
  return `${sign}${m}:${s.toFixed(2).padStart(5, '0')}`;
}

/**
 * Tempo digitado -> segundos. Aceita `1:39.20`, `1:02:03.5`, `99.2` (segundos) e um inteiro puro
 * (`2380`) como número de frame. `null` se não entender.
 */
export function parseTimeInput(text: string, fps = DEFAULT_FPS): number | null {
  const s = text.trim().replace(',', '.');
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s) / fps;
  if (/^\d+\.\d*$|^\.\d+$/.test(s)) return Number(s);
  const m = /^(?:(\d+):)?(\d+):(\d+(?:\.\d*)?)$/.exec(s);
  if (!m) return null;
  return (m[1] ? Number(m[1]) * 3600 : 0) + Number(m[2]) * 60 + Number(m[3]);
}

/** Leva `t` a um frame inteiro e dentro de [0, duração]. */
export function clampTime(t: number, duration: number, fps = DEFAULT_FPS): number {
  const d = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
  return Math.min(Math.max(0, t), d);
}

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
