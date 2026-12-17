import fs from 'node:fs';
import path from 'node:path';
import { OUT, buildTestPage, launch } from './common';
import { domReport, runDom } from './dom-compare';
import { pixelReport, runPixels } from './pixel-compare';
import { NOTES } from './notes';

const args = process.argv.slice(2);
const onlyDom = args.includes('--dom');
const onlyPixels = args.includes('--pixels');

fs.mkdirSync(OUT, { recursive: true });
const url = await buildTestPage();
const { browser, page } = await launch();
try {
  let md = '# Relatório de fidelidade do renderer\n\nGabarito: `reference-kit/captures/`. Gerado por `npm run fidelity`.\n\n';
  if (!onlyPixels) {
    const dom = await runDom(page, url);
    md += domReport(dom) + '\n';
    fs.writeFileSync(path.join(OUT, 'fidelity-dom.json'), JSON.stringify(dom.map(({ got, ...r }) => r), null, 1));
    const total = dom.filter((r) => r.ok).length;
    console.log(`DOM: ${total}/${dom.length} cenas OK`);
    for (const v of [...new Set(dom.map((r) => r.view))]) {
      const rs = dom.filter((r) => r.view === v);
      console.log(`  ${v}: ${rs.filter((r) => r.ok).length}/${rs.length}`);
    }
  }
  if (!onlyDom) {
    const px = await runPixels(page, url);
    const pmd = pixelReport(px);
    fs.writeFileSync(path.join(OUT, 'pixel-report.md'), '# Relatório de fidelidade (pixels)\n\n' + pmd);
    md += pmd + '\n';
    console.log(pmd.split('| Cena')[0]);
  }
  md += NOTES;
  fs.writeFileSync(path.join(OUT, 'fidelity-report.md'), md);
  console.log('Relatório: reference-kit/out/fidelity-report.md');
} finally { await browser.close(); }
