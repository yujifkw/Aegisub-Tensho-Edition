import type { NWindow } from './normalize';

export const TOL = { px: 0.5, pct: 0.05, alpha: 0.002 };

/** Compara dois valores de estilo: mesmo esqueleto, números dentro da tolerância, cores exatas. */
export function valuesMatch(a: string, b: string, tol = TOL): boolean {
  if (a === b) return true;
  const re = /-?\d*\.?\d+(?:e-?\d+)?/g;
  const na = a.match(re) ?? [];
  const nb = b.match(re) ?? [];
  if (na.length !== nb.length) return false;
  if (a.replace(re, '#') !== b.replace(re, '#')) return false;
  // posição de cada número dentro do valor: define unidade/tolerância
  let idx = 0;
  let ok = true;
  a.replace(re, (m, off: number) => {
    const i = idx++;
    const after = a.slice(off + m.length, off + m.length + 2);
    const before = a.slice(0, off);
    const diff = Math.abs(parseFloat(m) - parseFloat(nb[i]));
    let t: number;
    if (after.startsWith('px')) t = tol.px;
    else if (after.startsWith('%')) t = tol.pct;
    else if (/rgba?\([^)]*$/.test(before)) {
      // dentro de rgb()/rgba(): 4º número = alpha, os outros = canais exatos
      const inside = before.slice(before.lastIndexOf('(') + 1);
      const k = (inside.match(/,/g) ?? []).length;
      t = k === 3 ? tol.alpha : 0;
    } else t = 0;
    if (diff > t + 1e-9) ok = false;
    return m;
  });
  return ok;
}

function cmpStyle(path: string, a: Record<string, string>, b: Record<string, string>): string | null {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  const missing = kb.filter((k) => !(k in a));
  const extra = ka.filter((k) => !(k in b));
  if (missing.length || extra.length) {
    return `${path}: propriedades diferentes (faltam: ${missing.join(',') || '-'}; sobram: ${extra.join(',') || '-'})`;
  }
  for (const k of ka) {
    if (!valuesMatch(a[k], b[k])) return `${path}.${k}: obtido \`${a[k]}\` esperado \`${b[k]}\``;
  }
  return null;
}

const sameList = (a: string[], b: string[]) => a.join(' ') === b.join(' ');

/** Primeira diferença entre o DOM obtido e o esperado; `null` se idênticos (dentro da tolerância). */
export function compareDom(got: NWindow[], want: NWindow[]): string | null {
  if (got.length !== want.length) return `janelas: obtido ${got.length} esperado ${want.length}`;
  for (let i = 0; i < want.length; i++) {
    const g = got[i], w = want[i];
    const p = `janela ${i + 1}`;
    if (!sameList(g.classes, w.classes)) return `${p} classes: obtido [${g.classes}] esperado [${w.classes}]`;
    let d = cmpStyle(`${p}.style`, g.style, w.style);
    if (d) return d;
    d = cmpStyle(`${p}.captions-text`, g.textStyle, w.textStyle);
    if (d) return d;
    if (g.lines.length !== w.lines.length) return `${p} linhas: obtido ${g.lines.length} esperado ${w.lines.length}`;
    for (let l = 0; l < w.lines.length; l++) {
      const gl = g.lines[l], wl = w.lines[l];
      const pl = `${p} linha ${l + 1}`;
      d = cmpStyle(`${pl}.style`, gl.style, wl.style);
      if (d) return d;
      if (gl.segs.length !== wl.segs.length) return `${pl} segmentos: obtido ${gl.segs.length} esperado ${wl.segs.length}`;
      for (let s = 0; s < wl.segs.length; s++) {
        const gs = gl.segs[s], ws = wl.segs[s];
        const ps = `${pl} seg ${s + 1}`;
        if (gs.text !== ws.text) return `${ps} texto: obtido ${JSON.stringify(gs.text)} esperado ${JSON.stringify(ws.text)}`;
        if (!sameList(gs.classes, ws.classes)) return `${ps} classes: obtido [${gs.classes}] esperado [${ws.classes}]`;
        d = cmpStyle(`${ps}.style`, gs.style, ws.style);
        if (d) return d;
      }
    }
  }
  return null;
}
