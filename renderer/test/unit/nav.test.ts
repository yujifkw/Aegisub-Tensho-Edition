import { describe, expect, it } from 'vitest';
import { parseYtt } from '../../src/srv3/parse';
import { clampTime, currentLine, fmtClock, markers, nextSubtitleStart, parseTimeInput, prevSubtitleStart } from '../../src/time/nav';

const FPS = 30000 / 1001;
const F = 1000 / FPS; // ~33,37 ms
const p = (t: number, d: number) => `<p t="${t}" d="${d}"><s>x</s></p>`;
// falas em 1000, 5000, 9000 + rajada de 1 frame (KaraFX) a partir de 5200, uma por frame
const burst = Array.from({ length: 10 }, (_, i) => p(Math.round(5200 + i * F), Math.round(F))).join('');
const doc = parseYtt(`<timedtext format="3"><head></head><body>${p(1000, 2000)}${p(5000, 3000)}${burst}${p(9000, 1000)}</body></timedtext>`);

describe('legenda anterior/próxima', () => {
  it('pula para o próximo início', () => {
    expect(nextSubtitleStart(doc, 0, FPS)).toBe(1);
    expect(nextSubtitleStart(doc, 1.5, FPS)).toBe(5);
  });
  it('ignora inícios a menos de 2 frames do atual (rajada do KaraFX)', () => {
    const t = 5.2; // o próximo evento está 1 frame depois: não conta; o salto vai para o seguinte >= 2 frames
    const n = nextSubtitleStart(doc, t, FPS)!;
    expect(n * 1000).toBeGreaterThanOrEqual(5200 + 2 * F - 1);
    expect(n * 1000).toBeLessThan(5200 + 3 * F);
  });
  it('anterior volta para o início da fala', () => {
    expect(prevSubtitleStart(doc, 9.5, FPS)).toBe(9);
    expect(prevSubtitleStart(doc, 9.0, FPS)! * 1000).toBeCloseTo(5200 + 9 * F, -1); // a rajada, não a fala de 5 s
    expect(prevSubtitleStart(doc, 5.001, FPS)).toBe(1);
    expect(prevSubtitleStart(doc, 0.5, FPS)).toBeNull();
    expect(nextSubtitleStart(doc, 9.5, FPS)).toBeNull();
  });
});

describe('marcas da barra', () => {
  it('agrupa eventos de 1 frame consecutivos num traço só', () => {
    const m = markers(doc, FPS);
    expect(m).toHaveLength(4); // 1000, 5000, rajada, 9000
    expect(m[2].count).toBe(10);
  });
});

describe('loop da linha atual', () => {
  it('escolhe a fala, não o efeito de 1 frame', () => {
    expect(currentLine(doc, 5.5, FPS)).toEqual({ start: 5, end: 8 });
    expect(currentLine(doc, 4, FPS)).toBeNull();
  });
});

describe('tempo digitado', () => {
  it('entende m:ss.cc, h:mm:ss, segundos e frame', () => {
    expect(parseTimeInput('1:39.20')).toBeCloseTo(99.2, 5);
    expect(parseTimeInput('1:02:03.5')).toBeCloseTo(3723.5, 5);
    expect(parseTimeInput('99.2')).toBeCloseTo(99.2, 5);
    expect(parseTimeInput('300', FPS)).toBeCloseTo(300 / FPS, 5);
    expect(parseTimeInput('abc')).toBeNull();
    expect(parseTimeInput('')).toBeNull();
  });
  it('formata e limita', () => {
    expect(fmtClock(99.2)).toBe('1:39.20');
    expect(clampTime(-3, 10)).toBe(0);
    expect(clampTime(30, 10)).toBe(10);
    expect(clampTime(5, NaN)).toBe(5);
  });
});
