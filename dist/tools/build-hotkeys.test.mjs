import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { mergeHotkeys, canon, serialize, EXTRAS, EXTRAS_PANEL } from "./build-hotkeys.mjs";

const base = () => ({
  Default: { "app/exit": ["Alt-F4"], "video/play": ["Ctrl-Shift-U"] },
  "Subtitle Edit Box": { "edit/color/primary": ["Alt-1"] },
  Always: {},
});

test("canon ignora caixa e ordem dos modificadores", () => {
  assert.equal(canon("shift-ctrl-f5"), canon("Ctrl-Shift-F5"));
});

test("merge sem conflito preserva o padrão e acrescenta os extras", () => {
  const r = mergeHotkeys(base(), [{ combo: "F5", cmd: "x/y" }]);
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(r.hotkeys.Default["x/y"], ["F5"]);
  assert.deepEqual(r.hotkeys.Default["app/exit"], ["Alt-F4"]);
});

test("conflito com alternativa livre usa a alternativa", () => {
  const b = base(); b.Default["foo"] = ["F5"];
  const r = mergeHotkeys(b, [{ combo: "F5", cmd: "x/y", alt: "Ctrl-Shift-P" }]);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.applied[0].combo, "Ctrl-Shift-P");
  assert.equal(r.applied[0].usedAlt, true);
});

test("conflito sem alternativa livre é reportado e não sobrescreve", () => {
  const r = mergeHotkeys(base(), [{ combo: "Alt-F4", cmd: "x/y" }, { combo: "Alt-F4", cmd: "a/b", alt: "ctrl-shift-u" }], "Default", []);
  assert.equal(r.conflicts.length, 2);
  assert.deepEqual(r.hotkeys.Default["app/exit"], ["Alt-F4"]);
  assert.equal(r.hotkeys.Default["x/y"], undefined);
});

test("atalho ocupado só em contexto específico vira aviso, não conflito", () => {
  const r = mergeHotkeys(base(), [{ combo: "Alt-1", cmd: "x/y" }], "Default", []);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.warnings.length, 1);
  assert.equal(r.warnings[0].shadowedIn.ctx, "Subtitle Edit Box");
});

test("serialização no formato do Aegisub e idempotente", () => {
  const s = serialize(mergeHotkeys(base(), []).hotkeys);
  assert.match(s, /\t"Default" : \{/);
  assert.deepEqual(JSON.parse(s), JSON.parse(serialize(JSON.parse(s))));
});

test("preset do painel não repete combinação nem com as alternativas", () => {
  const all = EXTRAS_PANEL.flatMap((e) => [canon(e.combo), ...(e.alt ? [canon(e.alt)] : [])]);
  assert.equal(new Set(all).size, all.length);
});

test("preset do painel contra o hotkey padrão do fork: sem conflito e sem alternativa", () => {
  const def = new URL("../../aegisub/src/libresrc/default_hotkey.json", import.meta.url);
  if (!existsSync(def)) return;   // sem o submódulo
  const r = mergeHotkeys(JSON.parse(readFileSync(def, "utf8")), EXTRAS_PANEL);
  assert.deepEqual(r.conflicts, []);
  assert.ok(r.applied.every((a) => !a.usedAlt), "usou alternativa: " + JSON.stringify(r.applied.filter((a) => a.usedAlt)));
});

test("extras reais não têm combinação repetida", () => {
  const all = EXTRAS.map((e) => canon(e.combo));
  assert.equal(new Set(all).size, all.length);
});

test("tira as cores Alt-1..4 da caixa de texto e mantém outras combinações do comando", () => {
  const b = base();
  b["Subtitle Edit Box"]["edit/color/secondary"] = ["Alt-2", "Ctrl-Alt-2"];
  const r = mergeHotkeys(b);
  assert.equal(r.hotkeys["Subtitle Edit Box"]["edit/color/primary"], undefined);
  assert.deepEqual(r.hotkeys["Subtitle Edit Box"]["edit/color/secondary"], ["Ctrl-Alt-2"]);
  assert.equal(r.warnings.length, 0);
  assert.equal(r.removed.length, 2);
});

test("paleta de comandos: Ctrl-Space só no preset do painel e toma o lugar do video/focus_seek", () => {
  const b = base(); b.Default["video/focus_seek"] = ["Ctrl-Space"];
  const p = mergeHotkeys(b, EXTRAS_PANEL);
  assert.deepEqual(p.conflicts, []);
  assert.deepEqual(p.hotkeys.Default["tensho/palette"], ["Ctrl-Space"]);
  assert.equal(p.hotkeys.Default["video/focus_seek"], undefined);
  assert.ok(p.applied.some((a) => a.cmd === "tensho/palette" && !a.usedAlt));
  const z = mergeHotkeys(b, EXTRAS);   // preset do zip da Migration 06: o comando não existe lá
  assert.equal(z.hotkeys.Default["tensho/palette"], undefined);
  assert.deepEqual(z.hotkeys.Default["video/focus_seek"], ["Ctrl-Space"]);
  assert.ok(!EXTRAS.some((e) => e.cmd === "tensho/palette"));
});

test("preset do painel: F5 alterna, Shift-F5 troca o modo, Ctrl-F5 solta, sem as macros do Preview YT", () => {
  const r = mergeHotkeys(base(), EXTRAS_PANEL);
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(r.hotkeys.Default["tensho/preview/toggle"], ["F5"]);
  assert.deepEqual(r.hotkeys.Default["tensho/preview/mode"], ["Shift-F5"]);
  assert.deepEqual(r.hotkeys.Default["tensho/preview/detach"], ["Ctrl-F5"]);
  assert.ok(!Object.keys(r.hotkeys.Default).some((c) => c.includes("Preview YT")));
  assert.ok(EXTRAS_PANEL.some((e) => e.cmd === "automation/lua/TenshoScripts/-TenshoScripts"));
});

test("preset do painel: Alt-1..9 abrem as favoritas e Ctrl-Shift-T mostra o painel lateral", () => {
  const r = mergeHotkeys(base(), EXTRAS_PANEL);
  assert.deepEqual(r.conflicts, []);
  for (let n = 1; n <= 9; n++) assert.deepEqual(r.hotkeys.Default["tensho/favorite/" + n], ["Alt-" + n]);
  assert.deepEqual(r.hotkeys.Default["tensho/sidebar/toggle"], ["Ctrl-Shift-T"]);
  // as macros fixas perdem o Alt-N no preset do painel, mas o preset do zip da Migration 06 as mantém
  assert.ok(!Object.keys(r.hotkeys.Default).some((c) => c.startsWith("automation/lua/TenshoScripts/TenshoScripts/")));
  assert.equal(r.hotkeys.Default["automation/lua/TenshoScripts/-TenshoScripts"][0], "Ctrl-Alt-T");
  const z = mergeHotkeys(base(), EXTRAS);
  assert.deepEqual(z.hotkeys.Default["automation/lua/TenshoScripts/TenshoScripts/Fadeworks"], ["Alt-1"]);
  assert.equal(z.hotkeys.Default["tensho/favorite/1"], undefined);
  assert.equal(z.hotkeys.Default["tensho/sidebar/toggle"], undefined);
});

// 2.7: o Enter na grade ia para grid/fold/toggle (fechava as pastas) em vez de audio/commit (confirmar e próxima linha)
test("hotkey padrão do fork: Enter na grade não é de nenhum comando; audio/commit fica com o Enter", () => {
  const path = new URL("../../aegisub/src/libresrc/default_hotkey.json", import.meta.url);
  if (!existsSync(path)) return;
  const hk = JSON.parse(readFileSync(path, "utf8"));
  const grid = hk["Subtitle Grid"] ?? {};
  for (const [cmd, keys] of Object.entries(grid)) assert.ok(!keys.some((k) => canon(k) === "enter"), cmd + " usa Enter na grade");
  assert.ok(hk.Audio["audio/commit"].includes("Enter"));
  assert.deepEqual(grid["grid/fold/toggle"], ["Ctrl-Enter"]);
  // o preset do painel não reintroduz o Enter na grade
  const r = mergeHotkeys(hk, EXTRAS_PANEL);
  assert.ok(!Object.values(r.hotkeys["Subtitle Grid"]).some((keys) => keys.some((k) => canon(k) === "enter")));
});

// 2.14: atalhos das ações de linha (menu de contexto da grade); tabela final conferida no hotkey padrão real do fork
test("2.14: ações de linha ganham Ctrl-Q/E, Ctrl-Shift-Q/E e Ctrl-D; split/before vai para Alt-D; app/exit perde o Ctrl-Q", () => {
  const path = new URL("../../aegisub/src/libresrc/default_hotkey.json", import.meta.url);
  if (!existsSync(path)) return;
  const def = JSON.parse(readFileSync(path, "utf8"));
  for (const extras of [EXTRAS, EXTRAS_PANEL]) {
    const r = mergeHotkeys(def, extras);
    assert.deepEqual(r.conflicts, []);
    const D = r.hotkeys.Default;
    assert.deepEqual(D["subtitle/insert/before"], ["Ctrl-Q"]);
    assert.deepEqual(D["subtitle/insert/after"], ["Ctrl-E"]);
    assert.deepEqual(D["subtitle/insert/before/videotime"], ["Ctrl-Shift-Q"]);
    assert.deepEqual(D["subtitle/insert/after/videotime"], ["Ctrl-Shift-E"]);
    assert.deepEqual(D["edit/line/duplicate"], ["Ctrl-D"]);
    assert.deepEqual(D["edit/line/split/before"], ["Alt-D"]);
    assert.deepEqual(D["edit/line/split/after"], ["Ctrl-Shift-D"]);
    assert.deepEqual(D["tensho/ytt/export"], extras === EXTRAS_PANEL ? ["Ctrl-Shift-Y"] : undefined);
    assert.equal(D["app/exit"], undefined);
    // nenhuma combinação nova esconde outra num contexto específico (Áudio, Vídeo, caixa de texto, grade)
    assert.ok(!r.warnings.some((w) => ["Ctrl-Q", "Ctrl-E", "Ctrl-Shift-Q", "Ctrl-Shift-E", "Ctrl-D", "Alt-D"].includes(w.combo)), JSON.stringify(r.warnings));
    // as combinações não são repetidas no Default
    const seen = new Map();
    for (const [cmd, list] of Object.entries(D)) for (const k of list) {
      const c = canon(k);
      assert.ok(!seen.has(c), `${k} repetido: ${seen.get(c)} e ${cmd}`);
      seen.set(c, cmd);
    }
  }
});
