import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { CAPTURES, KIT, VIEWS, pageForView, readMeta, viewKind } from './common';
import { normalize } from './normalize';
import { compareDom } from './compare';

export interface DomResult { view: string; scene: string; ok: boolean; diff: string | null; got?: string }

export async function runDom(browserPage: Page, pageUrl: string): Promise<DomResult[]> {
  const xml = fs.readFileSync(path.join(KIT, 'calibracao.ytt'), 'utf8');
  const results: DomResult[] = [];
  for (const view of VIEWS) {
    // cada visão roda num contexto com o DPR do aparelho capturado
    const { page, close } = await pageForView(browserPage.context().browser()!, pageUrl, view);
    const meta = readMeta(view);
    for (const scene of Object.keys(meta.scenes).sort()) {
      const sm = meta.scenes[scene];
      const want = fs.readFileSync(path.join(CAPTURES, view, `${scene}.html`), 'utf8');
      let got = '';
      let diff: string | null;
      try {
        got = await page.evaluate(
          ([x, t, o]) => (window as any).tenshoRender(x, t, o),
          [xml, sm.t, {
            width: sm.player.width, height: sm.player.height, view: viewKind(view),
            displaySettings: meta.displaySettings,
          }] as const,
        );
        diff = compareDom(normalize(got), normalize(want));
      } catch (e) {
        diff = `erro: ${(e as Error).message}`;
      }
      results.push({ view, scene, ok: diff === null, diff, got });
    }
    await close();
  }
  return results;
}

export function domReport(results: DomResult[]): string {
  const scenes = [...new Set(results.map((r) => r.scene))].sort();
  const lines: string[] = [];
  lines.push('## Comparação de DOM', '');
  lines.push('| Visão | OK | Total | % |', '| :--- | ---: | ---: | ---: |');
  for (const v of VIEWS) {
    const rs = results.filter((r) => r.view === v);
    const ok = rs.filter((r) => r.ok).length;
    lines.push(`| ${v} | ${ok} | ${rs.length} | ${((100 * ok) / rs.length).toFixed(0)}% |`);
  }
  const all = results.filter((r) => r.ok).length;
  lines.push(`| **total** | ${all} | ${results.length} | ${((100 * all) / results.length).toFixed(0)}% |`, '');
  lines.push('| Cena | ' + VIEWS.join(' | ') + ' |', '| :--- |' + VIEWS.map(() => ' :---: |').join(''));
  for (const s of scenes) {
    lines.push(`| ${s} | ` + VIEWS.map((v) => (results.find((r) => r.view === v && r.scene === s)?.ok ? '✅' : '❌')).join(' | ') + ' |');
  }
  lines.push('', '### Primeira diferença de cada cena que falhou', '');
  for (const r of results.filter((r) => !r.ok)) lines.push(`- **${r.view} ${r.scene}**: ${r.diff}`);
  return lines.join('\n') + '\n';
}
