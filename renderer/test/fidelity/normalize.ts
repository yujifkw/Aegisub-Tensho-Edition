import { JSDOM } from 'jsdom';

/** Atributos e propriedades que não entram na comparação (ruído do player). */
const IGNORE_ATTRS = new Set(['id', 'tabindex', 'draggable', 'lang', 'dir', 'data-layer']);
const IGNORE_PROPS = (p: string) => p === 'touch-action' || /^border(-\w+)*-radius$/.test(p);

export interface NSeg { classes: string[]; text: string; style: Record<string, string> }
export interface NLine { classes: string[]; style: Record<string, string>; segs: NSeg[] }
export interface NWindow { classes: string[]; style: Record<string, string>; textClasses: string[]; textStyle: Record<string, string>; lines: NLine[] }

export function parseStyle(s: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!s) return out;
  // divide em ';' fora de parênteses/aspas
  let depth = 0, quote = '', cur = '';
  const parts: string[] = [];
  for (const ch of s) {
    if (quote) { cur += ch; if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ';' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  for (const p of parts) {
    const i = p.indexOf(':');
    if (i < 0) continue;
    const k = p.slice(0, i).trim().toLowerCase();
    const v = p.slice(i + 1).trim().replace(/&quot;/g, '"').replace(/\s+/g, ' ');
    if (!IGNORE_PROPS(k)) out[k] = v;
  }
  return out;
}

const cls = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).sort();

export function normalize(html: string): NWindow[] {
  const doc = new JSDOM(`<body>${html}</body>`).window.document;
  const wins = [...doc.querySelectorAll('.caption-window')];
  return wins.map((w) => {
    const text = w.querySelector('.captions-text');
    const lines = text ? [...text.querySelectorAll('.caption-visual-line')] : [];
    return {
      classes: cls(w),
      style: parseStyle(w.getAttribute('style')),
      textClasses: text ? cls(text) : [],
      textStyle: parseStyle(text?.getAttribute('style') ?? null),
      lines: lines.map((l) => ({
        classes: cls(l),
        style: parseStyle(l.getAttribute('style')),
        segs: [...l.children].map((s) => ({
          classes: cls(s),
          text: s.textContent ?? '',
          style: parseStyle(s.getAttribute('style')),
        })),
      })),
    };
  });
}
export { IGNORE_ATTRS };
