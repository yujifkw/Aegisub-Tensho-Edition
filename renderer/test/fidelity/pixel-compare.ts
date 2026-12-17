import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { Page } from 'playwright-core';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { CAPTURES, KIT, OUT, VIEWS, readMeta, viewKind, buildTestPage, launch } from './common';

export interface PixelResult {
  view: string; scene: string;
  /** % de pixels diferentes no quadro inteiro */
  frameDiffPct: number;
  /** % de pixels diferentes dentro da área das legendas (união dos retângulos das janelas, nossas + gabarito) */
  captionDiffPct: number | null;
  error?: string;
}

/** Visões comparadas por pixel. As do celular ficam de fora: os PNG vêm em DPR 2,625 com o botão de mudo do player por cima. */
export const PIXEL_VIEWS = VIEWS.filter((v) => !v.startsWith('mweb-'));

const CACHE = path.join(OUT, 'pixel-cache');
const DIFF = path.join(OUT, 'diff');

/** Extrai (e guarda em cache) o frame do calibracao.mp4 no instante `t` (s). */
function frameFor(t: number): string {
  fs.mkdirSync(CACHE, { recursive: true });
  const f = path.join(CACHE, `frame_${t}.png`);
  if (!fs.existsSync(f)) {
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(t), '-i', path.join(OUT, 'calibracao.mp4'), '-frames:v', '1', f]);
  }
  return f;
}

type Rect = { x: number; y: number; w: number; h: number };

function unionBox(rects: Rect[], W: number, H: number, pad = 4): Rect | null {
  if (!rects.length) return null;
  const x0 = Math.max(0, Math.floor(Math.min(...rects.map((r) => r.x)) - pad));
  const y0 = Math.max(0, Math.floor(Math.min(...rects.map((r) => r.y)) - pad));
  const x1 = Math.min(W, Math.ceil(Math.max(...rects.map((r) => r.x + r.w)) + pad));
  const y1 = Math.min(H, Math.ceil(Math.max(...rects.map((r) => r.y + r.h)) + pad));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

export async function runPixels(page: Page, pageUrl: string): Promise<PixelResult[]> {
  if (!fs.existsSync(path.join(OUT, 'calibracao.mp4'))) throw new Error('reference-kit/out/calibracao.mp4 não existe (rode reference-kit/build.ps1)');
  const xml = fs.readFileSync(path.join(KIT, 'calibracao.ytt'), 'utf8');
  fs.mkdirSync(DIFF, { recursive: true });
  await page.goto(pageUrl);
  const results: PixelResult[] = [];
  for (const view of PIXEL_VIEWS) {
    const meta = readMeta(view);
    for (const scene of Object.keys(meta.scenes).sort()) {
      const sm = meta.scenes[scene];
      try {
        const ref = PNG.sync.read(fs.readFileSync(path.join(CAPTURES, view, `${scene}.png`)));
        const frame = 'file:///' + frameFor(sm.t).replace(/\\/g, '/');
        await page.evaluate(([u, w, h]) => (window as any).tenshoSetBackground(u, w, h), [frame, sm.player.width, sm.player.height] as const);
        await page.evaluate(
          ([x, t, o]) => (window as any).tenshoRender(x, t, o),
          [xml, sm.t, { width: sm.player.width, height: sm.player.height, view: viewKind(view), displaySettings: meta.displaySettings }] as const,
        );
        const rects: Rect[] = await page.evaluate(() => (window as any).tenshoWindowRects());
        const shot = PNG.sync.read(await page.screenshot({ clip: { x: 0, y: 0, width: ref.width, height: ref.height } }));
        const diff = new PNG({ width: ref.width, height: ref.height });
        const n = pixelmatch(shot.data, ref.data, diff.data, ref.width, ref.height, { threshold: 0.15 });
        fs.writeFileSync(path.join(DIFF, `${view}_${scene}.png`), PNG.sync.write(diff));

        // área das legendas: nossas janelas + as do gabarito não existem como retângulos, então usamos só as nossas
        const box = unionBox(rects, ref.width, ref.height);
        let capPct: number | null = null;
        if (box) {
          let bad = 0;
          const [bx, by, bw, bh] = [box.x, box.y, box.w, box.h];
          for (let yy = by; yy < by + bh; yy++) {
            for (let xx = bx; xx < bx + bw; xx++) {
              const i = (yy * ref.width + xx) * 4;
              // pixelmatch pinta diferenças de vermelho (255,0,0) na imagem de diff
              if (diff.data[i] === 255 && diff.data[i + 1] === 0 && diff.data[i + 2] === 0) bad++;
            }
          }
          capPct = (100 * bad) / (box.w * box.h);
        }
        results.push({ view, scene, frameDiffPct: (100 * n) / (ref.width * ref.height), captionDiffPct: capPct });
      } catch (e) {
        results.push({ view, scene, frameDiffPct: NaN, captionDiffPct: null, error: (e as Error).message });
      }
    }
  }
  return results;
}

export function pixelReport(results: PixelResult[]): string {
  const scenes = [...new Set(results.map((r) => r.scene))].sort();
  const f = (r?: PixelResult) => (!r || r.error ? 'erro' : `${(r.captionDiffPct ?? 0).toFixed(1)}%`);
  const lines: string[] = ['## Comparação de pixels', ''];
  lines.push('Percentual de pixels diferentes (pixelmatch, limiar 0,15) **dentro da área das legendas** (união das janelas, +4 px);',
    'imagens de diferença em `reference-kit/out/diff/<visão>_<cena>.png`. Sem meta fixa nesta etapa.', '');
  lines.push('| Visão | média (área da legenda) | média (quadro inteiro) | cenas ≤ 2% na legenda |', '| :--- | ---: | ---: | ---: |');
  for (const v of PIXEL_VIEWS) {
    const rs = results.filter((r) => r.view === v && !r.error);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
    const cap = rs.map((r) => r.captionDiffPct).filter((x): x is number => x !== null);
    lines.push(`| ${v} | ${avg(cap).toFixed(2)}% | ${avg(rs.map((r) => r.frameDiffPct)).toFixed(2)}% | ${cap.filter((x) => x <= 2).length}/${cap.length} |`);
  }
  lines.push('', '| Cena | ' + PIXEL_VIEWS.join(' | ') + ' |', '| :--- |' + PIXEL_VIEWS.map(() => ' ---: |').join(''));
  for (const s of scenes) lines.push(`| ${s} | ` + PIXEL_VIEWS.map((v) => f(results.find((r) => r.view === v && r.scene === s))).join(' | ') + ' |');
  const errs = results.filter((r) => r.error);
  if (errs.length) lines.push('', ...errs.map((e) => `- erro ${e.view} ${e.scene}: ${e.error}`));
  return lines.join('\n') + '\n';
}

if (process.argv[1] && /pixel-compare\.ts$/.test(process.argv[1])) {
  const url = await buildTestPage();
  const { browser, page } = await launch();
  try {
    const res = await runPixels(page, url);
    const md = pixelReport(res);
    fs.writeFileSync(path.join(OUT, 'pixel-report.md'), '# Relatório de fidelidade (pixels)\n\n' + md);
    console.log(md.split('| Cena')[0]);
  } finally { await browser.close(); }
}
