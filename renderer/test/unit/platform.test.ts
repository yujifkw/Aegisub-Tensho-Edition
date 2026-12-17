// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseYtt } from '../../src/srv3/parse';
import { renderAt } from '../../src/layout/render';
import { segmentStyle } from '../../src/layout/style';
import { edgeShadow, windowBox } from '../../src/layout/math';
import { ANDROID_FONT_STACK, DEFAULT_EFFECT_LIMITS, EDGE_MWEB, PLATFORMS, adaptPen, effectReport, eventsForPlatform, platformRules } from '../../src/layout/platform';
import { VIEW_SIZE, isApproximate, isMobileView, platformOf } from '../../src/layout/views';
import type { Pen } from '../../src/srv3/types';

const pen = (o: Partial<Pen>): Pen => ({ id: 1, extra: {}, ...o });
const FULL = pen({ sz: 300, fs: 3, fc: '#FFAA00', fo: 128, bc: '#112233', bo: 200, et: 3, ec: '#FF0000', of: 2, b: true });

describe('visões e plataformas', () => {
  it('mapeia visão -> plataforma', () => {
    expect(platformOf('desktop')).toBe('pc');
    expect(platformOf('mweb-portrait')).toBe('mweb');
    expect(platformOf('mweb-landscape')).toBe('mweb');
    expect(platformOf('app-android')).toBe('android');
    expect(platformOf('app-ios')).toBe('ios');
    expect(isMobileView('theater')).toBe(false);
    expect(isMobileView('app-ios')).toBe(true);
    expect(isApproximate('mweb-landscape')).toBe(false);
    expect(isApproximate('app-android')).toBe(true);
  });
  it('apps usam o tamanho da paisagem do mweb', () => {
    expect(VIEW_SIZE['app-android']).toEqual(VIEW_SIZE['mweb-landscape']);
    expect(VIEW_SIZE['mweb-portrait']).toEqual({ width: 412, height: 231.75 });
  });
});

describe('regras do mweb (medidas nas capturas)', () => {
  const base = 232 / 22.5; // 10,3111 (retrato)
  it('texto sem pen vale 1,5x; pen com sz continua normal', () => {
    const r = platformRules('mweb-portrait');
    expect(parseFloat(segmentStyle(undefined, base, null, r)['font-size'])).toBeCloseTo(15.4667, 3);
    expect(parseFloat(segmentStyle(pen({ sz: 100 }), base, null, r)['font-size'])).toBeCloseTo(10.3111, 3);
    // no PC o texto solto é 1x
    expect(parseFloat(segmentStyle(undefined, base, null, PLATFORMS.pc)['font-size'])).toBeCloseTo(10.3111, 3);
  });
  it('coluna esquerda ignora ah (left: 2%) e o centro não muda', () => {
    expect(windowBox(6, 7, 50, PLATFORMS.mweb.snapLeftColumn).style.left).toBe('2%');
    expect(windowBox(6, 7, 50, false).style.left).toBe('8.72%');
    expect(windowBox(7, 50, 100, PLATFORMS.mweb.snapLeftColumn).style.left).toBe('50%');
  });
  it('sombras com piso de 1 px (retrato) e escala normal (paisagem)', () => {
    // retrato 10,3111: glow 1px; chanfro ±1px; dura 1 camada; suave 2 camadas
    expect(edgeShadow(3, '#000000', base, 1, EDGE_MWEB)).toBe(Array(5).fill('rgb(0, 0, 0) 0px 0px 1px').join(', '));
    expect(edgeShadow(2, '#000000', base, 1, EDGE_MWEB)).toBe('rgb(0, 0, 0) 1px 1px, rgb(0, 0, 0) -1px -1px');
    expect(edgeShadow(1, '#000000', base, 1, EDGE_MWEB)).toBe('rgb(0, 0, 0) 1px 1px');
    expect(edgeShadow(4, '#000000', base, 1, EDGE_MWEB)).toBe('rgb(0, 0, 0) 1px 1px 1px, rgb(0, 0, 0) 1px 1px 1.3222px');
    // paisagem 18,3111
    const b2 = 412 / 22.5;
    expect(edgeShadow(3, '#000000', b2, 1, EDGE_MWEB)).toContain('0px 0px 1.1444px');
    expect(edgeShadow(1, '#000000', b2, 1, EDGE_MWEB)).toBe('rgb(0, 0, 0) 1px 1px, rgb(0, 0, 0) 1.5px 1.5px');
    expect(edgeShadow(4, '#000000', b2, 1, EDGE_MWEB)).toBe(
      'rgb(0, 0, 0) 1.1444px 1.1444px 1.7167px, rgb(0, 0, 0) 1.1444px 1.1444px 2.2889px, rgb(0, 0, 0) 1.1444px 1.1444px 2.8611px');
  });
});

describe('App Android (aproximado)', () => {
  const r = platformRules('app-android');
  const base = 412 / 22.5;
  it('é aproximado e ignora o que a documentação manda ignorar', () => {
    expect(r.approximate).toBe(true);
    const p = adaptPen(FULL, r)!;
    expect(p.fo).toBeUndefined();
    expect(p.et).toBeUndefined();
    expect(p.ec).toBeUndefined();
    expect(p.sz).toBeUndefined();
    expect(p.fs).toBeUndefined();
    expect(p.of).toBeUndefined();
    expect(p.bc).toBe('#000000');
    expect(p.bo).toBe(204);
    // cor, negrito e o resto ficam
    expect(p.fc).toBe('#FFAA00');
    expect(p.b).toBe(true);
    expect(FULL.fo).toBe(128); // o original não muda
  });
  it('estilo final: texto opaco, sem sombra, fonte e tamanho padrão, fundo preto', () => {
    const st = segmentStyle(FULL, base, null, r);
    expect(st['color']).toBe('rgb(255, 170, 0)');
    expect(st['text-shadow']).toBeUndefined();
    expect(st['background']).toBe('rgba(0, 0, 0, 0.8)');
    expect(st['font-family']).toMatch(/^Montserrat/);
    expect(st['vertical-align']).toBeUndefined();
    expect(parseFloat(st['font-size'])).toBeCloseTo(base * 1.5, 3);
  });
  it('descarta legenda que começa em 0 ms', () => {
    const doc = parseYtt('<timedtext format="3"><head></head><body><p t="0" d="1000"><s>a</s></p><p t="1" d="1000"><s>b</s></p></body></timedtext>');
    expect(eventsForPlatform(doc.events, r).map((e) => e.t)).toEqual([1]);
    expect(eventsForPlatform(doc.events, PLATFORMS.ios)).toHaveLength(2);
    const host = document.createElement('div');
    renderAt(doc, 0.5, host, { width: 915, height: 412, view: 'app-android' });
    expect(host.querySelectorAll('.caption-window')).toHaveLength(1);
    renderAt(doc, 0.5, host, { width: 915, height: 412, view: 'app-ios' });
    expect(host.querySelectorAll('.caption-window')).toHaveLength(2);
  });
});

describe('App Android: aparência do texto padrão (2.14)', () => {
  const r = platformRules('app-android');
  const base = 412 / 22.5;
  it('texto sem pen usa Montserrat e a caixa semitransparente', () => {
    const st = segmentStyle(undefined, base, null, r);
    expect(st['font-family']).toBe(ANDROID_FONT_STACK);
    expect(st['background']).toBe('rgba(0, 0, 0, 0.8)');
  });
  it('PC, mweb e iOS continuam com a fonte do YouTube', () => {
    for (const id of ['pc', 'mweb', 'ios'] as const)
      expect(segmentStyle(undefined, base, null, PLATFORMS[id])['font-family']).toContain('YouTube Noto');
  });
  it('o container do Android liga o CSS da caixa arredondada', () => {
    expect(r.layoutClass).toContain('tensho-android');
    expect(PLATFORMS.ios.layoutClass).not.toContain('tensho-android');
  });
});

describe('App iOS (aproximado)', () => {
  const r = platformRules('app-ios');
  const base = 412 / 22.5;
  it('respeita fo e sz, ignora sombra, fonte e fundo', () => {
    const p = adaptPen(FULL, r)!;
    expect(p.fo).toBe(128);
    expect(p.sz).toBe(300);
    expect(p.et).toBeUndefined();
    expect(p.fs).toBeUndefined();
    expect(p.of).toBeUndefined();
    expect(p.bc).toBe('#000000');
    const st = segmentStyle(FULL, base, null, r);
    expect(st['color']).toBe('rgba(255, 170, 0, 0.502)');
    expect(parseFloat(st['font-size'])).toBeCloseTo(base * 1.5, 3); // sz 300 = 150%
    expect(st['text-shadow']).toBeUndefined();
  });
  it('texto escondido (karaokê nativo) não ganha fundo', () => {
    const hidden = adaptPen(pen({ fo: 0, bo: 0 }), r)!;
    expect(hidden.bo).toBe(0);
    expect(segmentStyle(pen({ fo: 0, bo: 0 }), base, null, r)['background']).toBe('rgba(8, 8, 8, 0)');
  });
  it('texto solto também fica sobre fundo preto', () => {
    expect(segmentStyle(undefined, base, null, r)['background']).toBe('rgb(0, 0, 0)');
  });
});

describe('PC não muda', () => {
  it('adaptPen devolve o mesmo pen', () => {
    expect(adaptPen(FULL, PLATFORMS.pc)).toBe(FULL);
    expect(adaptPen(FULL, PLATFORMS.mweb)).toBe(FULL);
    expect(adaptPen(undefined, PLATFORMS.pc)).toBeUndefined();
  });
});

describe('aviso de YTT pesado nos apps', () => {
  const FPS = 30000 / 1001;
  const mk = (n: number, d: number, extraWp = 0) => {
    const wps = Array.from({ length: extraWp }, (_, i) => `<wp id="${i + 1}" ap="7" ah="50" av="${i % 100}" />`).join('');
    const ps = Array.from({ length: n }, (_, i) => `<p t="${i * 40}" d="${d}"><s>x</s></p>`).join('');
    return parseYtt(`<timedtext format="3"><head>${wps}</head><body>${ps}</body></timedtext>`);
  };
  it('YTT normal não avisa', () => {
    expect(effectReport(mk(30, 2000), FPS).heavy).toBe(false);
  });
  it('muitos eventos de 1 frame avisam', () => {
    const rep = effectReport(mk(200, 33), FPS);
    expect(rep.heavy).toBe(true);
    expect(rep.reasons[0]).toMatch(/1 frame/);
  });
  it('muitas posições avisam e os limites são parametrizáveis', () => {
    const d = mk(30, 2000, 80);
    expect(effectReport(d, FPS).heavy).toBe(true);
    expect(effectReport(d, FPS, { ...DEFAULT_EFFECT_LIMITS, maxPositions: 200 }).heavy).toBe(false);
  });
});
