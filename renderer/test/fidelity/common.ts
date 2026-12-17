import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';
import { build } from 'esbuild';
import type { ViewName } from '../../src/layout/views';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RENDERER = path.resolve(HERE, '../..');
export const REPO = path.resolve(RENDERER, '..');
export const KIT = path.join(REPO, 'reference-kit');
export const CAPTURES = path.join(KIT, 'captures');
export const OUT = path.join(KIT, 'out');
export const FID_OUT = path.join(OUT, 'fidelity-build');

export const VIEWS = ['desktop', 'theater', 'fullscreen', 'user-a', 'user-b', 'user-c', 'mweb-portrait', 'mweb-landscape'] as const;
export type View = (typeof VIEWS)[number];

export interface SceneMeta { t: number; player: { x: number; y: number; width: number; height: number } }
export interface ViewMeta { view: string; displaySettings: any; scenes: Record<string, SceneMeta> }

export function readMeta(view: string): ViewMeta {
  return JSON.parse(fs.readFileSync(path.join(CAPTURES, view, 'meta.json'), 'utf8'));
}

export function viewKind(view: string): ViewName {
  return view === 'theater' || view === 'fullscreen' || view === 'mweb-portrait' || view === 'mweb-landscape' ? view : 'desktop';
}

/** Empacota o renderer + CSS + fontes e gera a página de teste. Devolve a URL file://. */
export async function buildTestPage(): Promise<string> {
  fs.mkdirSync(FID_OUT, { recursive: true });
  await build({
    entryPoints: [path.join(HERE, 'entry.ts')],
    bundle: true,
    format: 'iife',
    outfile: path.join(FID_OUT, 'bundle.js'),
    loader: { '.ttf': 'file' },
    assetNames: '[name]',
    logLevel: 'error',
  });
  const page = path.join(FID_OUT, 'page.html');
  fs.writeFileSync(
    page,
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="bundle.css">
<style>html,body{margin:0;background:#222}#player{position:relative}</style></head>
<body><div id="player" class="tensho-player"></div><script src="bundle.js"></script></body></html>`,
  );
  return 'file:///' + page.replace(/\\/g, '/');
}

export async function launch(): Promise<{ browser: Browser; page: Page }> {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  return { browser, page };
}

/** Fator de escala do aparelho em cada visão do gabarito (o celular medido tem DPR 2,625; o texto mede diferente que em DPR 1). */
export function viewDsf(view: string): number {
  return view.startsWith('mweb-') ? 2.625 : 1;
}

/** Abre a página de teste num contexto com o DPR da visão. */
export async function pageForView(browser: Browser, pageUrl: string, view: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const mobile = view.startsWith('mweb-');
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 915, height: 915 } : { width: 1920, height: 1080 },
    deviceScaleFactor: viewDsf(view), isMobile: mobile, hasTouch: mobile,
  });
  const page = await ctx.newPage();
  await page.goto(pageUrl);
  return { page, close: () => ctx.close() };
}
