// Gera o hotkey.json do Tensho Edition: atalhos padrão do Aegisub (arch1t3cht, migration06-01) + os nossos.
// Uso: node build-hotkeys.mjs --default <default_hotkey.json> --out <hotkey.json>
// Falha (código 1) com a lista de conflitos se algum atalho obrigatório estiver ocupado no mesmo contexto.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const T = "automation/lua/TenshoScripts/TenshoScripts/";
const P = "automation/lua/tensho_preview/Tensho/Preview YT/";

// alt: alternativa usada se a combinação principal estiver ocupada (sem alt: falha)
// Ações de linha do menu de contexto da grade (2.14). O Ctrl-D era do "dividir antes do quadro atual" (vai para o
// Alt-D; "dividir depois", Ctrl-Shift-D, não muda) e o Ctrl-Q era o app/exit (Sair segue no menu Arquivo e no Alt-F4).
export const LINE_EXTRAS = [
  { combo: "Ctrl-Q", cmd: "subtitle/insert/before" },
  { combo: "Ctrl-E", cmd: "subtitle/insert/after" },
  { combo: "Ctrl-Shift-Q", cmd: "subtitle/insert/before/videotime" },
  { combo: "Ctrl-Shift-E", cmd: "subtitle/insert/after/videotime" },
  { combo: "Ctrl-D", cmd: "edit/line/duplicate" },
  { combo: "Alt-D", cmd: "edit/line/split/before" },
];

export const EXTRAS = [
  ...LINE_EXTRAS,
  { combo: "Ctrl-Alt-T", cmd: "automation/lua/TenshoScripts/-TenshoScripts" },
  { combo: "F5", cmd: P + "Atualizar", alt: "Ctrl-Shift-U" },
  { combo: "Shift-F5", cmd: P + "Ir para o frame atual", alt: "Ctrl-Shift-J" },
  { combo: "Ctrl-F5", cmd: P + "Abrir", alt: "Ctrl-Shift-P" },
  ...["Fadeworks", "Glitch", "Karaoke FX", "Rainbow Wave", "Shake", "Transform",
    "Text and Font FX", "Split Lines", "Fix Lines"].map((n, i) => ({ combo: "Alt-" + (i + 1), cmd: T + n })),
];

// Preset do Edition com o painel nativo (Aegisub do nosso fork, -AegisubSource local): o preview vive dentro do
// Aegisub e acompanha vídeo e legenda sozinho. F5 alterna Aegisub <-> YouTube no lugar do vídeo (nos modos
// "lado a lado" e "solto" liga/desliga o preview), Shift-F5 troca o modo e Ctrl-F5 solta numa janela.
// As macros Tensho/Preview YT/* continuam instaladas (menu Automação) como reserva, mas sem atalho.
// Alt-1..9 abrem as favoritas (Tensho/Favorites, as mesmas do painel lateral) em vez das nove macros fixas: o fork
// semeia os favoritos com essas nove macros na ordem do Alt, e quem reordena as favoritas muda o Alt-N (2.4).
export const EXTRAS_PANEL = [
  ...EXTRAS.filter((e) => !e.cmd.startsWith(P) && !e.cmd.startsWith(T)),
  ...Array.from({ length: 9 }, (_, i) => ({ combo: "Alt-" + (i + 1), cmd: "tensho/favorite/" + (i + 1) })),
  { combo: "Ctrl-Shift-T", cmd: "tensho/sidebar/toggle" },
  // Exportar YTT (YTSubConverter), 2.14: só existe no Aegisub do nosso fork
  { combo: "Ctrl-Shift-Y", cmd: "tensho/ytt/export" },
  { combo: "F5", cmd: "tensho/preview/toggle", alt: "Ctrl-Shift-U" },
  { combo: "Shift-F5", cmd: "tensho/preview/mode", alt: "Ctrl-Shift-J" },
  { combo: "Ctrl-F5", cmd: "tensho/preview/detach", alt: "Ctrl-Shift-P" },
  // Paleta de comandos (2.2): só existe no Aegisub do nosso fork, por isso não vale no preset do zip da Migration 06.
  // O Ctrl-Space era do video/focus_seek (ver REMOVE_SHADOWING); o fork já o move para Ctrl-Shift-Space.
  { combo: "Ctrl-Space", cmd: "tensho/palette" },
];

const MODS = ["ctrl", "alt", "shift"];
// Forma canônica de uma combinação (ordem dos modificadores e caixa não importam)
export function canon(combo) {
  const parts = combo.split("-");
  const key = parts.pop().toLowerCase();
  const mods = parts.map((m) => m.toLowerCase()).sort((a, b) => MODS.indexOf(a) - MODS.indexOf(b));
  return [...mods, key].join("-");
}

// Quem usa a combinação em cada contexto: [{ctx, cmd}]
function owners(hk, combo) {
  const c = canon(combo), out = [];
  for (const [ctx, cmds] of Object.entries(hk))
    for (const [cmd, list] of Object.entries(cmds)) if (list.some((k) => canon(k) === c)) out.push({ ctx, cmd });
  return out;
}

// Devolve { hotkeys, applied: [{combo,cmd,usedAlt}], conflicts: [...], warnings: [...] }.
// Conflito = mesma combinação já usada no contexto Default (ou em qualquer contexto que sempre vale: Always).
// Aviso = combinação usada num contexto mais específico (ex.: Subtitle Edit Box), que prevalece sobre o Default
// quando o foco está nele; o atalho nosso continua valendo fora desse contexto.
// Atalhos padrão que o usuário decidiu tirar para as favoritas valerem em todo lugar (14/12/2026):
// Alt-1..4 eram as cores na caixa de texto e escondiam Fadeworks, Glitch, Karaoke FX e Rainbow Wave.
// Ctrl-Space era do video/focus_seek no Default; no preset do painel a paleta de comandos fica com ele (2.2).
// 2.14: app/exit (Ctrl-Q) e edit/line/split/before (Ctrl-D) entram só para ceder essas combinações às ações de linha.
export const REMOVE_SHADOWING = ["edit/color/primary", "edit/color/secondary", "edit/color/outline", "edit/color/shadow", "video/focus_seek",
  "app/exit", "edit/line/split/before"];

export function mergeHotkeys(base, extras = EXTRAS, ctx = "Default", removeShadowing = REMOVE_SHADOWING) {
  const hotkeys = JSON.parse(JSON.stringify(base));
  hotkeys[ctx] ??= {};
  const applied = [], conflicts = [], warnings = [], removed = [];
  // tira, desses comandos, só as combinações que um extra vai usar (o comando some se ficar sem atalho)
  const wanted = new Set(extras.map((e) => canon(e.combo)));
  for (const [octx, cmds] of Object.entries(hotkeys))
    for (const cmd of removeShadowing) {
      const list = cmds[cmd];
      if (!list) continue;
      const keep = list.filter((k) => !wanted.has(canon(k)));
      for (const k of list) if (wanted.has(canon(k))) removed.push({ ctx: octx, cmd, combo: k });
      if (keep.length) cmds[cmd] = keep; else delete cmds[cmd];
    }
  for (const e of extras) {
    let combo = e.combo, usedAlt = false;
    // o próprio comando já ter a combinação (ex.: o hotkey padrão do fork já traz tensho/palette) não é conflito
    const clash = (c) => owners(hotkeys, c).filter((o) => (o.ctx === ctx || o.ctx === "Always") && !(o.ctx === ctx && o.cmd === e.cmd));
    if (clash(combo).length && e.alt) {
      if (clash(e.alt).length === 0) { combo = e.alt; usedAlt = true; }
    }
    const c = clash(combo);
    if (c.length) { conflicts.push({ combo, cmd: e.cmd, with: c }); continue; }
    for (const o of owners(hotkeys, combo)) if (!(o.ctx === ctx && o.cmd === e.cmd)) warnings.push({ combo, cmd: e.cmd, shadowedIn: o });
    const list = (hotkeys[ctx][e.cmd] ??= []);
    if (!list.some((k) => canon(k) === canon(combo))) list.push(combo);
    applied.push({ combo, cmd: e.cmd, usedAlt });
  }
  return { hotkeys, applied, conflicts, warnings, removed };
}

// Mesmo formato do Aegisub: tabs, `"chave" : valor`, chaves ordenadas
export function serialize(hk) {
  const sorted = (o) => Array.isArray(o) ? o : Object.fromEntries(Object.keys(o).sort().map((k) => [k, sorted(o[k])]));
  return JSON.stringify(sorted(hk), null, "\t").replace(/^(\t*"(?:[^"\\]|\\.)*"): /gm, "$1 : ") + "\n";
}

function main() {
  const a = process.argv.slice(2);
  const get = (n) => a[a.indexOf(n) + 1];
  const def = get("--default"), out = get("--out");
  if (!def || !out) { console.error("uso: --default <default_hotkey.json> --out <hotkey.json> [--panel]"); process.exit(2); }
  const base = JSON.parse(readFileSync(def, "utf8"));
  const r = mergeHotkeys(base, a.includes("--panel") ? EXTRAS_PANEL : EXTRAS);
  if (r.conflicts.length) {
    console.error("CONFLITOS de atalho (sem alternativa livre):");
    for (const c of r.conflicts) console.error(`  ${c.combo} -> ${c.cmd}\n    ocupado por: ${c.with.map((w) => w.ctx + ": " + w.cmd).join("; ")}`);
    process.exit(1);
  }
  writeFileSync(out, serialize(r.hotkeys), "utf8");
  for (const x of r.applied) console.log(`${x.combo.padEnd(11)} ${x.cmd}${x.usedAlt ? "   (alternativa)" : ""}`);
  for (const x of r.removed) console.log(`REMOVIDO: ${x.combo} de ${x.cmd} (${x.ctx})`);
  for (const w of r.warnings)
    console.log(`AVISO: ${w.combo} (${w.cmd}) fica sobreposto no contexto "${w.shadowedIn.ctx}" por ${w.shadowedIn.cmd}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
