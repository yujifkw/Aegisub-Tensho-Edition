// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseYtt } from '../../src/srv3/parse';
import { activeEvents, renderAt, splitLines } from '../../src/layout/render';
import { buildSegments } from '../../src/layout/style';
import { segmentStyle } from '../../src/layout/style';

const Z = '\u200b';
const YTT = `<timedtext format="3"><head>
<wp id="1" ap="7" ah="50" av="100" /><wp id="2" ap="0" ah="2" av="9" />
<ws id="1" ju="2" /><ws id="2" ju="0" />
<pen id="1" sz="100" fc="#A0AAB4" fo="0" bo="0" /><pen id="2" sz="300" fc="#FEFEFE" fo="254" bo="0" b="1" />
<pen id="3" rb="1" fc="#FEFEFE" fo="254" bo="0" /><pen id="4" rb="2" fc="#FEFEFE" fo="254" bo="0" /><pen id="5" rb="4" fc="#FEFEFE" fo="254" bo="0" />
</head><body>
<p t="1000" d="2000" wp="1" ws="1"><s p="1">${Z}</s>${Z}<s p="2">${Z} ${Z}Oi${Z} ${Z}</s></p>
<p t="2000" d="2000" wp="2" ws="2"><s p="2">linha 1\nlinha 2</s></p>
<p t="2000" d="2000" wp="2" ws="2"><s p="3">漢</s><s p="4">(</s><s p="5">かん</s><s p="4">)</s></p>
</body></timedtext>`;

describe('activeEvents', () => {
  const doc = parseYtt(YTT);
  it('usa t0 <= t < t0+d, em ordem do arquivo', () => {
    expect(activeEvents(doc, 0.5)).toHaveLength(0);
    expect(activeEvents(doc, 1).map((e) => e.t)).toEqual([1000]);
    expect(activeEvents(doc, 2.5).map((e) => e.t)).toEqual([1000, 2000, 2000]);
    expect(activeEvents(doc, 3).map((e) => e.t)).toEqual([2000, 2000]);
    expect(activeEvents(doc, 4)).toHaveLength(0);
  });
});

describe('splitLines', () => {
  it('quebra linha em \\n dentro de um segmento', () => {
    const doc = parseYtt(YTT);
    const lines = splitLines(doc, doc.events[1]);
    expect(lines.map((l) => l.map((s) => s.text))).toEqual([['linha 1'], ['linha 2']]);
  });
});

describe('buildSegments (ruby)', () => {
  it('base + ( + anotação + ) viram um segmento só', () => {
    const st = {};
    const segs = buildSegments([
      { text: 'x', style: st },
      { text: '漢', rb: 1, style: st }, { text: '(', rb: 2, style: st }, { text: 'かん', rb: 4, style: st }, { text: ')', rb: 2, style: st },
    ]);
    expect(segs).toHaveLength(2);
    expect(segs[1].nodes).toEqual([{ kind: 'ruby', base: '漢', open: '(', rt: 'かん', close: ')' }]);
  });
});

describe('segmentStyle', () => {
  it('sem pen: padrões do player', () => {
    const s = segmentStyle(undefined, 33.4222);
    expect(s['background']).toBe('rgba(8, 8, 8, 0.75)');
    expect(s['color']).toBe('rgb(255, 255, 255)');
    expect(s['font-size']).toBe('33.4222px');
  });
  it('opções do espectador só preenchem o que o pen não define', () => {
    const pen = { id: 2, sz: 100, fc: '#FEFEFE', fo: 254, bo: 0, extra: {} };
    const ds = { fontFamily: 3, fontSizeIncrement: 1, background: '#000', backgroundOpacity: 1, color: '#ff0' };
    const a = segmentStyle(pen, 32, ds);
    expect(a['font-size']).toBe('32px');
    expect(a['background']).toBe('rgba(0, 0, 0, 0)');
    expect(a['color']).toBe('rgba(254, 254, 254, 0.996)');
    expect(a['font-family']).toContain('Deja Vu Sans Mono');
    const b = segmentStyle(undefined, 32, ds);
    expect(b['font-size']).toBe('40px');
    expect(b['background']).toBe('rgb(0, 0, 0)');
    expect(b['color']).toBe('rgb(255, 255, 0)');
  });
});

describe('renderAt (estrutura)', () => {
  const doc = parseYtt(YTT);
  const host = () => { const d = document.createElement('div'); document.body.append(d); return d; };

  it('monta container > caption-window > captions-text > caption-visual-line > segmentos', () => {
    const root = renderAt(doc, 1.5, host(), { width: 1920, height: 1080, view: 'fullscreen' });
    expect(root.className).toBe('ytp-caption-window-container');
    const wins = root.querySelectorAll('.caption-window');
    expect(wins).toHaveLength(1);
    expect(wins[0].className).toBe('caption-window ytp-caption-window-bottom');
    const segs = wins[0].querySelectorAll('.captions-text > .caption-visual-line > .ytp-caption-segment');
    expect([...segs].map((s) => s.textContent)).toEqual([Z, Z, `${Z} ${Z}Oi${Z} ${Z}`]);
    expect((wins[0] as HTMLElement).getAttribute('style')).toContain('bottom: 2%');
  });

  it('janela do topo à esquerda com duas linhas e ruby', () => {
    const root = renderAt(doc, 2.5, host(), { width: 1920, height: 1080, view: 'fullscreen' });
    const wins = root.querySelectorAll('.caption-window');
    expect(wins).toHaveLength(3);
    expect(wins[1].className).toBe('caption-window ytp-caption-window-top');
    expect(wins[1].querySelectorAll('.caption-visual-line')).toHaveLength(2);
    expect(wins[2].querySelector('ruby rt')?.textContent).toBe('かん');
    const style = (wins[1] as HTMLElement).getAttribute('style')!;
    expect(style).toContain('text-align: left');
    expect(style).toContain('left: 3.92%');
    expect(style).toContain('max-width: 94.08%');
  });

  it('com controlsVisible o container ganha a classe de margens extras', () => {
    const root = renderAt(doc, 1.5, host(), { width: 1920, height: 1080, view: 'fullscreen', controlsVisible: true });
    expect(root.classList.contains('tensho-controls-visible')).toBe(true);
  });
});
