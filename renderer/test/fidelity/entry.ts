// Ponto de entrada empacotado (esbuild) e carregado na página de teste do Edge.
import '../../src/fonts/fonts.css';
import '../../src/style/captions.css';
import { parseYtt } from '../../src/srv3/parse';
import { renderAt } from '../../src/layout/render';
import type { RenderOptions } from '../../src/layout/render';
import type { YttDocument } from '../../src/srv3/types';

let cache: { xml: string; doc: YttDocument } | null = null;

async function ready(): Promise<void> {
  const faces = ['16px Roboto', 'bold 16px Roboto', 'italic 16px Roboto', 'italic bold 16px Roboto', '16px "Carrois Gothic SC"'];
  await Promise.all(faces.map((f) => document.fonts.load(f, 'AaÁçã')));
  await document.fonts.ready;
}

(window as any).tenshoRender = async (xml: string, t: number, opts: RenderOptions): Promise<string> => {
  await ready();
  if (!cache || cache.xml !== xml) cache = { xml, doc: parseYtt(xml) };
  const host = document.getElementById('player') as HTMLElement;
  host.style.width = `${opts.width}px`;
  host.style.height = `${opts.height}px`;
  const root = renderAt(cache.doc, t, host, opts);
  return root.outerHTML;
};

/** Fundo do player para a comparação de pixels: frame do vídeo (16:9) centralizado, faixas pretas no resto. */
(window as any).tenshoSetBackground = async (url: string, width: number, height: number): Promise<void> => {
  const host = document.getElementById('player') as HTMLElement;
  host.style.width = `${width}px`;
  host.style.height = `${height}px`;
  const vw = Math.min(width, (height * 16) / 9);
  const vh = vw * (9 / 16);
  const img = new Image();
  img.src = url;
  await img.decode();
  host.style.backgroundColor = '#000';
  host.style.backgroundImage = `url("${url}")`;
  host.style.backgroundRepeat = 'no-repeat';
  host.style.backgroundSize = `${vw}px ${vh}px`;
  host.style.backgroundPosition = 'center';
};

/** Retângulos (relativos ao player) das janelas de legenda, para delimitar a área comparada. */
(window as any).tenshoWindowRects = (): { x: number; y: number; w: number; h: number }[] => {
  const host = document.getElementById('player') as HTMLElement;
  const o = host.getBoundingClientRect();
  return [...host.querySelectorAll('.caption-window')].map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
  });
};
