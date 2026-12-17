import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseYtt, decodeEntities } from '../../src/srv3/parse';

const YTT = `<?xml version="1.0" encoding="utf-8"?><timedtext format="3"><head>
<wp id="0" ap="7" ah="50" av="100" foo="x" /><ws id="1" ju="2" pd="0" sd="0" wfo="0" />
<pen id="1" sz="100" fc="#FEFEFE" fo="254" bo="0" b="1" zz="9" /></head>
<body><p t="1000" d="2000" wp="0" ws="1" extra="q"><s p="1">Olá &amp; &#x41;&lt;</s>solto<s>b<br/>c</s></p></body></timedtext>`;

describe('parseYtt', () => {
  it('lê pens, ws e wp com tipos numéricos e guarda atributos desconhecidos em extra', () => {
    const d = parseYtt(YTT);
    expect(d.windowPositions.get(0)).toMatchObject({ ap: 7, ah: 50, av: 100, extra: { foo: 'x' } });
    expect(d.windowStyles.get(1)).toMatchObject({ ju: 2, pd: 0 });
    expect(d.pens.get(1)).toMatchObject({ sz: 100, fc: '#FEFEFE', fo: 254, bo: 0, b: true, extra: { zz: '9' } });
  });

  it('lê eventos, segmentos, texto solto, entidades e <br/>', () => {
    const d = parseYtt(YTT);
    expect(d.events).toHaveLength(1);
    const ev = d.events[0];
    expect(ev).toMatchObject({ t: 1000, d: 2000, wp: 0, ws: 1, extra: { extra: 'q' } });
    expect(ev.segments.map((s) => [s.p, s.text])).toEqual([[1, 'Olá & A<'], [undefined, 'solto'], [undefined, 'b\nc']]);
  });

  it('decodifica entidades numéricas e nomeadas', () => {
    expect(decodeEntities('&lt;a&gt; &quot;x&quot; &apos;y&apos; &#8203;')).toBe('<a> "x" \'y\' \u200b');
  });

  it('ignora BOM e lê o YTT de calibração inteiro', () => {
    const file = path.resolve(__dirname, '../../../reference-kit/calibracao.ytt');
    if (!fs.existsSync(file)) return;
    const d = parseYtt(fs.readFileSync(file, 'utf8'));
    expect(d.events.length).toBeGreaterThan(100);
    expect(d.pens.size).toBeGreaterThan(200);
    // o primeiro evento começa com o segmento de espaço de largura zero
    expect(d.events[0].segments[0].text).toBe('\u200b');
  });
});
