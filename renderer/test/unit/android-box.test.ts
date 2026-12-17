// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseYtt } from '../../src/srv3/parse';
import { renderAt } from '../../src/layout/render';

const YTT = `<timedtext format="3"><head><wp id="0" ap="7" ah="50" av="100"/><ws id="0" ju="2"/>
<pen id="1" fc="#FF4040" fo="254" b="1"/><pen id="2" fc="#FEFEFE" fo="254" b="1"/><pen id="3" fc="#FFE0A0" fo="254" b="1"/></head>
<body><p t="1000" d="2000" wp="0" ws="0"><s p="1">Take</s><s p="2"> my </s><s p="3">soul</s></p></body></timedtext>`;

function render(view: 'app-android' | 'mweb-landscape') {
  const host = document.createElement('div');
  document.body.appendChild(host);
  renderAt(parseYtt(YTT), 1.5, host, { width: 915, height: 412, view });
  return host;
}

describe('Android: uma caixa de fundo por linha (2.15)', () => {
  it('linha de 3 trechos de cores diferentes: um retângulo só, nos trechos nenhum fundo', () => {
    const host = render('app-android');
    const lines = host.querySelectorAll<HTMLElement>('.caption-visual-line');
    expect(lines).toHaveLength(1);
    expect(lines[0].style.background).toContain('rgba(0, 0, 0, 0.8)');
    const segs = host.querySelectorAll<HTMLElement>('.ytp-caption-segment');
    expect(segs.length).toBe(3);
    const withBg = [...segs].filter((s) => /rgba|#|rgb/.test(s.style.background));
    expect(withBg).toHaveLength(0);
    // espaço entre trechos fica dentro da caixa (texto preservado) e as laterais têm respiro
    expect([...segs].map((s) => s.textContent).join('')).toBe('Take my soul');
    expect(parseFloat(lines[0].style.paddingLeft)).toBeGreaterThan(0);
    expect(lines[0].style.paddingLeft).toBe(lines[0].style.paddingRight);
  });
  it('Android ignora o negrito do pen; o mweb continua com ele', () => {
    const a = render('app-android');
    expect(a.querySelector<HTMLElement>('.ytp-caption-segment')!.style.fontWeight).toBe('');
    const m = render('mweb-landscape');
    expect(m.querySelector<HTMLElement>('.ytp-caption-segment')!.style.fontWeight).toBe('bold');
  });
  it('mweb segue com um fundo por trecho', () => {
    const m = render('mweb-landscape');
    const segs = m.querySelectorAll<HTMLElement>('.ytp-caption-segment');
    expect([...segs].every((s) => s.style.background !== '' && s.style.background !== 'none')).toBe(true);
  });
});
