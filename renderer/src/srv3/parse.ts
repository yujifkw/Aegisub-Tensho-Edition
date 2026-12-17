import type {
  CaptionEvent, Extra, Pen, Segment, WindowPosition, WindowStyle, YttDocument,
} from './types';

/** Decodifica entidades XML (&amp; &lt; &gt; &quot; &apos; &#N; &#xH;). */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(code); } catch { return m; }
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e] ?? m;
  });
}

type Token =
  | { kind: 'open'; name: string; attrs: Record<string, string>; selfClose: boolean }
  | { kind: 'close'; name: string }
  | { kind: 'text'; text: string };

function parseAttrs(src: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([^\s=\/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) attrs[m[1]] = decodeEntities(m[2] ?? m[3] ?? '');
  return attrs;
}

function tokenize(xml: string): Token[] {
  const tokens: Token[] = [];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/\s*([^\s>]+)\s*>|<([^\s>\/]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    if (m[1] !== undefined) tokens.push({ kind: 'text', text: m[1] });
    else if (m[2] !== undefined) tokens.push({ kind: 'close', name: m[2] });
    else if (m[3] !== undefined) {
      const rest = m[4] ?? '';
      const selfClose = /\/\s*$/.test(rest);
      tokens.push({ kind: 'open', name: m[3], attrs: parseAttrs(rest), selfClose });
    } else if (m[5] !== undefined) tokens.push({ kind: 'text', text: decodeEntities(m[5]) });
  }
  return tokens;
}

function pickNum(attrs: Record<string, string>, key: string, used: Set<string>): number | undefined {
  if (!(key in attrs)) return undefined;
  used.add(key);
  const n = Number(attrs[key]);
  return Number.isFinite(n) ? n : undefined;
}
function pickStr(attrs: Record<string, string>, key: string, used: Set<string>): string | undefined {
  if (!(key in attrs)) return undefined;
  used.add(key);
  return attrs[key];
}
function pickBool(attrs: Record<string, string>, key: string, used: Set<string>): boolean | undefined {
  const n = pickNum(attrs, key, used);
  return n === undefined ? undefined : n !== 0;
}
function restOf(attrs: Record<string, string>, used: Set<string>): Extra {
  const extra: Extra = {};
  for (const k of Object.keys(attrs)) if (!used.has(k)) extra[k] = attrs[k];
  return extra;
}

function parsePen(a: Record<string, string>): Pen {
  const u = new Set<string>();
  const pen: Pen = {
    id: pickNum(a, 'id', u) ?? 0,
    fs: pickNum(a, 'fs', u), sz: pickNum(a, 'sz', u),
    b: pickBool(a, 'b', u), i: pickBool(a, 'i', u), u: pickBool(a, 'u', u),
    fc: pickStr(a, 'fc', u), fo: pickNum(a, 'fo', u),
    bc: pickStr(a, 'bc', u), bo: pickNum(a, 'bo', u),
    et: pickNum(a, 'et', u), ec: pickStr(a, 'ec', u),
    of: pickNum(a, 'of', u), rb: pickNum(a, 'rb', u), hg: pickNum(a, 'hg', u),
    extra: {},
  };
  pen.extra = restOf(a, u);
  return pen;
}

function parseWs(a: Record<string, string>): WindowStyle {
  const u = new Set<string>();
  const ws: WindowStyle = {
    id: pickNum(a, 'id', u) ?? 0,
    ju: pickNum(a, 'ju', u), pd: pickNum(a, 'pd', u), sd: pickNum(a, 'sd', u), wfo: pickNum(a, 'wfo', u),
    extra: {},
  };
  ws.extra = restOf(a, u);
  return ws;
}

function parseWp(a: Record<string, string>): WindowPosition {
  const u = new Set<string>();
  const wp: WindowPosition = {
    id: pickNum(a, 'id', u) ?? 0,
    ap: pickNum(a, 'ap', u), ah: pickNum(a, 'ah', u), av: pickNum(a, 'av', u),
    extra: {},
  };
  wp.extra = restOf(a, u);
  return wp;
}

/**
 * YTT (srv3) -> modelo tipado. Tolerante: atributos/tags desconhecidos não quebram.
 * Texto solto dentro de `<p>` vira segmento sem `p` (usa o pen do próprio `<p>` ou o padrão).
 * `<br/>` vira "\n".
 */
export function parseYtt(xml: string): YttDocument {
  const doc: YttDocument = {
    pens: new Map(), windowStyles: new Map(), windowPositions: new Map(), events: [],
  };
  if (xml.charCodeAt(0) === 0xfeff) xml = xml.slice(1);
  const tokens = tokenize(xml);

  let ev: CaptionEvent | null = null;
  let seg: Segment | null = null;

  const pushText = (text: string) => {
    if (!ev) return;
    if (seg) seg.text += text;
    else ev.segments.push({ text, extra: {} });
  };

  for (const tk of tokens) {
    if (tk.kind === 'open') {
      switch (tk.name) {
        case 'pen': { const p = parsePen(tk.attrs); doc.pens.set(p.id, p); break; }
        case 'ws': { const w = parseWs(tk.attrs); doc.windowStyles.set(w.id, w); break; }
        case 'wp': { const w = parseWp(tk.attrs); doc.windowPositions.set(w.id, w); break; }
        case 'p': {
          const u = new Set<string>();
          ev = {
            t: pickNum(tk.attrs, 't', u) ?? 0, d: pickNum(tk.attrs, 'd', u) ?? 0,
            p: pickNum(tk.attrs, 'p', u), wp: pickNum(tk.attrs, 'wp', u), ws: pickNum(tk.attrs, 'ws', u),
            segments: [], extra: {},
          };
          ev.extra = restOf(tk.attrs, u);
          doc.events.push(ev);
          if (tk.selfClose) ev = null;
          break;
        }
        case 's': {
          if (!ev) break;
          const u = new Set<string>();
          seg = { p: pickNum(tk.attrs, 'p', u), t: pickNum(tk.attrs, 't', u), text: '', extra: {} };
          seg.extra = restOf(tk.attrs, u);
          ev.segments.push(seg);
          if (tk.selfClose) seg = null;
          break;
        }
        case 'br': pushText('\n'); break;
        default: break;
      }
    } else if (tk.kind === 'close') {
      if (tk.name === 's') seg = null;
      else if (tk.name === 'p') { ev = null; seg = null; }
    } else {
      pushText(tk.text);
    }
  }
  return doc;
}
