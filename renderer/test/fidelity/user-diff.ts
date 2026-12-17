import fs from 'node:fs';
import path from 'node:path';
import { CAPTURES } from './common';
import { normalize } from './normalize';
const uv = process.argv[2];
const only = process.argv[3];
for (let n = 1; n <= 21; n++) {
  const sc = 'cena' + String(n).padStart(2, '0');
  if (only && sc !== only) continue;
  const a = normalize(fs.readFileSync(path.join(CAPTURES, 'desktop', sc + '.html'), 'utf8'));
  const b = normalize(fs.readFileSync(path.join(CAPTURES, uv, sc + '.html'), 'utf8'));
  const out: string[] = [];
  const cmp = (p: string, x: Record<string,string>, y: Record<string,string>) => {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (x[k] !== y[k]) out.push(`${p}.${k}: ${x[k]} -> ${y[k]}`);
  };
  if (a.length !== b.length) out.push(`janelas ${a.length} -> ${b.length}`);
  a.forEach((w, i) => { const v = b[i]; if (!v) return;
    if (w.classes.join() !== v.classes.join()) out.push(`w${i} classes ${w.classes} -> ${v.classes}`);
    cmp(`w${i}`, w.style, v.style); cmp(`w${i}.text`, w.textStyle, v.textStyle);
    w.lines.forEach((l, j) => { const m = v.lines[j]; if (!m) { out.push(`w${i} linhas`); return; }
      cmp(`w${i}l${j}`, l.style, m.style);
      if (l.segs.length !== m.segs.length) out.push(`w${i}l${j} segs ${l.segs.length}->${m.segs.length}`);
      l.segs.forEach((s, k) => { const t = m.segs[k]; if (!t) return;
        if (s.classes.join() !== t.classes.join()) out.push(`w${i}l${j}s${k} classes ${s.classes} -> ${t.classes}`);
        if (s.text !== t.text) out.push(`w${i}l${j}s${k} text`);
        cmp(`w${i}l${j}s${k}`, s.style, t.style); }); }); });
  console.log(sc, out.length ? '\n  ' + out.slice(0, +(process.env.MAX || 6)).map(x => x.length > 260 ? x.slice(0, 260) + '…' : x).join('\n  ') : 'igual');
}
