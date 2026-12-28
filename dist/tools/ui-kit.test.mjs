// Testes das funcoes puras do kit das janelas das ferramentas (aegisub/src/tensho/ui-kit/kit.js, etapa 2.5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { H } = require('../../aegisub/src/tensho/ui-kit/kit.js');

test('parseNum: inteiros, decimais, virgula e lixo', () => {
  assert.equal(H.parseNum('42', true), 42);
  assert.equal(H.parseNum(' -3 ', true), -3);
  assert.equal(H.parseNum('3,75', false), 3.75);
  assert.equal(H.parseNum('7.9', true), 7);          // inteiro trunca, como o spin do Aegisub
  assert.equal(H.parseNum('1e3', false), 1000);
  assert.equal(H.parseNum('', false), null);
  assert.equal(H.parseNum('abc', false), null);
  assert.equal(H.parseNum('1.2.3', false), null);
});

test('clamp e passo das setinhas respeitam min/max e nao acumulam lixo de ponto flutuante', () => {
  assert.equal(H.clamp(500, 0, 100), 100);
  assert.equal(H.clamp(-5, 0, null), 0);
  assert.equal(H.clamp(5, null, null), 5);
  const f = { cls: 'floatedit', min: 0, max: 100, step: 0.1 };
  assert.equal(H.stepValue(f, 0.2, 1), 0.3);          // 0.2 + 0.1 sem 0.30000000000000004
  assert.equal(H.stepValue(f, 100, 1), 100);
  const i = { cls: 'intedit', min: 0, max: 10, step: 0 };
  assert.equal(H.stepValue(i, 10, 1), 10);
  assert.equal(H.stepValue(i, 0, -1), 0);
  assert.equal(H.stepValue(i, 4, 1), 5);
  assert.equal(H.stepFor({ cls: 'floatedit', step: 0 }, 0.5), 0.1);   // valor pequeno: passo fino
  assert.equal(H.stepFor({ cls: 'floatedit', step: 0 }, 12), 1);
});

test('fmtNum', () => {
  assert.equal(H.fmtNum(3.9, true), '3');
  assert.equal(H.fmtNum(0.30000000000000004, false), '0.3');
  assert.equal(H.fmtNum(10, false), '10');
});

test('colunas e titulo: rotulo no topo, de ponta a ponta, vira titulo', () => {
  const ctrls = [
    { cls: 'label', label: 'Shake', x: 0, y: 0, w: 4, h: 1 },
    { cls: 'checkbox', label: 'Lembrar', x: 0, y: 1, w: 4, h: 1 },
    { cls: 'label', label: 'Amp', x: 0, y: 2, w: 1, h: 1 },
    { cls: 'intedit', x: 1, y: 2, w: 1, h: 1 },
  ];
  assert.equal(H.columns(ctrls), 4);
  assert.equal(H.isTitle(ctrls[0], 4, ctrls), true);
  assert.equal(H.isTitle(ctrls[2], 4, ctrls), false);
  // rotulo curto na primeira linha ao lado de outro controle nao e titulo
  const row = [{ cls: 'label', label: 'A', x: 0, y: 0, w: 1, h: 1 }, { cls: 'edit', x: 1, y: 0, w: 1, h: 1 }];
  assert.equal(H.isTitle(row[0], 2, row), false);
  assert.equal(H.isSpacer({ cls: 'label', label: '  ' }), true);
  assert.equal(H.isSpacer({ cls: 'label', label: 'x' }), false);
});

test('botoes: Enter = ultimo ok/yes/save, Esc = cancel (senao close/no), primario = o do Enter', () => {
  const b1 = [{ label: 'Aplicar', id: 'ok' }, { label: 'Ajuda', id: '' }, { label: 'Cancelar', id: 'cancel' }];
  assert.deepEqual(H.buttonRoles(b1), { enter: 0, esc: 2, primary: 0 });
  const b2 = [{ label: 'OK', id: 'close' }];
  assert.deepEqual(H.buttonRoles(b2), { enter: -1, esc: 0, primary: 0 });   // so um botao: e o primario e o Esc
  const b3 = [{ label: 'Sim', id: 'yes' }, { label: 'Nao', id: 'no' }, { label: 'Salvar', id: 'save' }];
  assert.deepEqual(H.buttonRoles(b3), { enter: 2, esc: 1, primary: 2 });
  const b4 = [{ label: 'A', id: '' }, { label: 'B', id: '' }];
  assert.deepEqual(H.buttonRoles(b4), { enter: -1, esc: -1, primary: -1 });
});

test('cores: ida e volta com alfa cru', () => {
  assert.deepEqual(H.colorIn('#FF8040', false), { hex: '#FF8040', alpha: 0 });
  assert.deepEqual(H.colorIn('#FF804080', true), { hex: '#FF8040', alpha: 128 });
  assert.deepEqual(H.colorIn('lixo', true), { hex: '#000000', alpha: 0 });
  assert.deepEqual(H.parseHex('ff8040', false, 0), { hex: '#FF8040', alpha: 0 });
  assert.deepEqual(H.parseHex(' #f84 ', false, 0), { hex: '#FF8844', alpha: 0 });
  assert.deepEqual(H.parseHex('#FF8040', true, 64), { hex: '#FF8040', alpha: 64 });   // sem alfa digitado, mantém o atual
  assert.deepEqual(H.parseHex('#FF804080', true, 0), { hex: '#FF8040', alpha: 128 });
  for (const bad of ['', '#', '#12', '#12345', 'vermelho', '#FF804080']) assert.equal(H.parseHex(bad, false, 0), null, bad);
  assert.equal(H.colorOut('#ff8040', 0, false), '#FF8040');
  assert.equal(H.colorOut('#FF8040', 128, true), '#FF804080');
  assert.equal(H.colorOut('#FF8040', 5, true), '#FF804005');
  assert.equal(H.cssForColor('#FF0000', 0), 'rgba(255,0,0,1.000)');
  assert.equal(H.cssForColor('#FF0000', 255), 'rgba(255,0,0,0.000)');
});

test('texto sobre o destaque: claro sobre escuro e escuro sobre claro', () => {
  assert.equal(H.contrastText('rgb(20,30,200)'), '#fff');
  assert.equal(H.contrastText('#f5e050'), '#101114');
  assert.equal(H.contrastText('rgba(109, 141, 255, 1)'), '#fff');
});

/* ---------- layouts por ferramenta (2.6) ---------- */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const layoutDir = path.join(here, '../../aegisub/src/tensho/ui-kit/layouts');
const layouts = {};
for (const f of readdirSync(layoutDir).filter((n) => n.endsWith('.json'))) layouts[path.basename(f, '.json')] = JSON.parse(readFileSync(path.join(layoutDir, f), 'utf8'));
// Diálogos extraídos das ferramentas reais (functions/tensho_*.lua do Backend, rótulos em inglês); ver fixtures/ui-dialogs.json
const dialogs = JSON.parse(readFileSync(path.join(here, 'fixtures/ui-dialogs.json'), 'utf8'));
function normalized(id) {
  return dialogs[id].controls.map((c) => {
    const o = { ...c };
    if (o.cls == null && /^alpha_/.test(o.name || '')) { o.cls = 'alpha'; o.value = '&HFF&'; }   // class_alpha do Transform (alpha em hex)
    if (o.cls === 'floatedit' && o.value == null) o.value = 0;
    if (o.cls === 'dropdown' && o.value == null) o.value = (o.items || [''])[0];
    if (o.cls === 'color') o.value = o.value || '#FFFFFF';
    return o;
  });
}

test('layouts: um por ferramenta, com JSON válido e a lista de nomes para casar pelo título', () => {
  for (const id of ['fadeworks', 'shake', 'transform', 'textfx', 'splitlines', 'fixlines']) {
    assert.ok(layouts[id], 'falta o layout ' + id);
    assert.ok(Array.isArray(layouts[id].sections) && layouts[id].sections.length > 0, id);
    assert.ok(Array.isArray(layouts[id].match) && layouts[id].match.length > 0, id);
  }
});

test('layouts: aplicados ao diálogo real, todo name continua presente, uma vez, com o mesmo controle (tipo)', () => {
  for (const id of Object.keys(layouts)) {
    if (layouts[id].auto) continue;   // layout automático (2.9): sem plano, a grade do Lua com os extras do kit
    for (const lang of ['pt', 'en']) {
      const controls = normalized(id);
      const plan = H.buildPlan(layouts[id], controls, lang);
      assert.ok(plan, `${id}: o layout tem que servir ao diálogo (${lang})`);
      const seen = [];
      const walk = (it) => {
        if (it.kind === 'preview') return;
        if (it.kind === 'pair') it.controls.forEach((c) => seen.push(c));
        else if (it.kind === 'curve') { it.controls.forEach((c) => seen.push(c)); it.hide.forEach((h) => seen.push(h.control)); }
        else if (it.kind === 'ease') { /* só desenha: os controles têm as suas linhas */ }
        else if (it.kind === 'frame') it.fields.forEach(walk);
        else { seen.push(it.control); (it.reveals || []).forEach(walk); }
      };
      plan.sections.forEach((s) => s.items.forEach(walk));
      plan.extras.forEach(walk);
      plan.hidden.forEach((h) => seen.push(h.control));
      if (plan.remember) seen.push(plan.remember);
      const names = controls.filter((c) => c.cls !== 'label').map((c) => c.name).sort();
      assert.deepEqual(seen.map((c) => c.name).sort(), names, `${id}/${lang}: nomes`);
      for (const c of seen) assert.strictEqual(controls.find((o) => o.name === c.name), c, `${id}: o mesmo controle (mesmo tipo ${c.cls})`);
      assert.equal(new Set(seen).size, seen.length, `${id}: nenhum controle duplicado`);
    }
  }
});

test('layouts: as seis ferramentas da 2.6 e as novas da 2.8 existem', () => {
  for (const id of ['gradient', 'gradient_styles', 'curves', 'curves_bezier', 'rainbow']) assert.ok(layouts[id], 'falta o layout ' + id);
});

test('layouts: os rótulos saem em pt e en, e sem rótulo no layout vale o do Lua (sem os dois pontos)', () => {
  const t = H.buildPlan(layouts.transform, normalized('transform'), 'pt');
  assert.equal(t.sections[0].title, 'Tempo');
  assert.equal(H.buildPlan(layouts.transform, normalized('transform'), 'en').sections[0].title, 'Timing');
  const c1 = t.sections[1].items[0];
  assert.equal(c1.kind, 'switch');
  assert.equal(c1.control.name, 'use_c1');
  assert.deepEqual(c1.reveals.map((r) => r.control.name), ['c1']);   // a cor só aparece com o interruptor ligado
  const fs = t.sections[2].items[0];
  assert.deepEqual(fs.reveals[0].controls.map((c) => c.name), ['fs_from', 'fs_to']);   // par "de -> para"
  const sk = H.buildPlan(layouts.shake, normalized('shake'), 'en');
  assert.equal(sk.remember.name, 'rem_sk');                      // "Lembrar último" vai para o rodapé
  assert.equal(H.labelFor(normalized('shake').find((c) => c.name === 'interval'), normalized('shake')), 'Interval (ms)');
  assert.equal(sk.sections[2].items[0].ui, 'segmented');
});

test('layouts: nome desconhecido ou layout inexistente cai no automático (null), sem quebrar', () => {
  const controls = normalized('shake');
  const bad = { sections: [{ rows: [{ name: 'nao_existe' }] }] };
  assert.equal(H.buildPlan(bad, controls, 'en'), null);
  assert.equal(H.buildPlan({ sections: [{ rows: [{ pair: ['amp_x', 'fantasma'] }] }] }, controls, 'en'), null);
  assert.equal(H.buildPlan({ sections: [], remember: 'sumiu' }, controls, 'en'), null);
  assert.equal(H.buildPlan({ sections: [{ when: { name: 'mode', index: 0 }, rows: [] }] }, controls, 'en'), null);   // "when" cita um name que não existe
  assert.equal(H.buildPlan(null, controls, 'en'), null);
  assert.equal(H.buildPlan({}, controls, 'en'), null);
  assert.equal(H.pickLayout(layouts, 'nao-existe', 'Ferramenta qualquer'), null);
  assert.equal(H.pickLayout(undefined, 'shake', ''), null);
  // citar um layout de outra ferramenta num diálogo que não tem os names também não quebra
  assert.equal(H.buildPlan(layouts.transform, controls, 'en'), null);
});

test('layouts: escolhidos pelo id, ou pelo título quando não há id', () => {
  assert.equal(H.pickLayout(layouts, 'fadeworks', ''), layouts.fadeworks);
  assert.equal(H.pickLayout(layouts, null, 'TenshoScripts: FadeWorks'), layouts.fadeworks);
  assert.equal(H.pickLayout(layouts, undefined, 'Text and Font FX'), layouts.textfx);
  assert.equal(H.pickLayout(layouts, undefined, 'Shake'), layouts.shake);
  assert.equal(H.pickLayout(layouts, undefined, 'Gradient'), null);
  assert.equal(H.pickLayout(layouts, undefined, ''), null);
  assert.equal(H.pickLayout(layouts, 'x', 'Transform'), layouts.transform);   // id desconhecido, mas o título casa
});

test('layouts: seções condicionais (modo do TextFX) e dropdowns curtos como segmentado', () => {
  const controls = normalized('textfx');
  const mode = controls.find((c) => c.name === 'mode');
  const plan = H.buildPlan(layouts.textfx, controls, 'en');
  const conds = plan.sections.filter((s) => s.when);
  assert.equal(conds.length, 4);
  const v = (i) => mode.items[i];
  assert.equal(H.whenMatches(conds[0].when, mode, v(0)), true);
  assert.equal(H.whenMatches(conds[0].when, mode, v(1)), false);
  assert.equal(H.whenMatches(conds[1].when, mode, v(1)), true);   // máquina de escrever e embaralhar dividem os campos
  assert.equal(H.whenMatches(conds[1].when, mode, v(2)), true);
  assert.equal(H.whenMatches(conds[3].when, mode, v(4)), true);
  assert.equal(H.isSegmentable(controls.find((c) => c.name === 'inv_dir')), true);   // 3 itens
  assert.equal(H.isSegmentable(mode), false);                                           // 5 itens: continua lista
  assert.equal(H.isSegmentable({ cls: 'dropdown', items: ['a'] }), false);
  assert.equal(H.isSegmentable({ cls: 'edit', items: ['a', 'b'] }), false);
});

test('automático: título decorativo some, & do wx some, colunas de rótulo e de controle', () => {
  const controls = normalized('fixlines');
  const title = controls[0];
  assert.equal(H.isDecorTitle(title, controls), true);
  assert.equal(H.isDecorTitle(controls.find((c) => c.label && c.label.startsWith('New X')), controls), false);
  assert.equal(H.stripMnemonic('By &Letter'), 'By Letter');
  assert.equal(H.stripMnemonic('Text && Fonts FX'), 'Text & Fonts FX');
  const sk = normalized('shake');
  const cols = H.autoColumns(sk, H.columns(sk));
  assert.equal(cols.length, H.columns(sk));   // o espaçador de 6 colunas do Lua conta
  assert.equal(cols[0], 'max-content');   // rótulos
  assert.match(cols[1], /^minmax/);       // campos
  assert.equal(H.tr({ pt: 'a', en: 'b' }, 'pt'), 'a');
  assert.equal(H.tr('x', 'en'), 'x');
  assert.equal(H.tr(undefined, 'en'), null);
});

/* ---------- etapa 2.8: botões, abas, links, prévia, curva ---------- */
import { spawnSync } from 'node:child_process';

const btn = (label, id = '') => ({ label, caption: label, id });

test('botões: o rodapé segue a ordem do Lua (Aplicar à esquerda) e só o ok ganha o destaque', () => {
  const buttons = [btn('Apply', 'ok'), btn('By Letter'), btn('Help'), btn('Cancel', 'cancel')];
  assert.deepEqual(H.footerOrder(buttons, []), [0, 1, 2, 3]);                 // a mesma ordem da lista, sem reordenar
  assert.equal(H.buttonRoles(buttons).primary, 0);                           // o destaque é do ok, sem mudar a posição
  assert.deepEqual(H.footerOrder(buttons, [1]), [0, 2, 3]);                  // um botão escondido (modo virou aba) só sai
  // Fadeworks, Transform e Shake: [Aplicar] [...] [Ajuda] [Cancelar]
  const tr = [btn('Apply', 'ok'), btn('Help'), btn('Cancel', 'cancel')];
  assert.deepEqual(H.footerOrder(tr, []).map((i) => tr[i].label), ['Apply', 'Help', 'Cancel']);
});

test('abas (modo que o Lua abre por um botão): reconhece pelo id do layout, esconde o botão e cai no rodapé se não achar', () => {
  const buttons = [btn('Apply', 'ok'), btn('Styles'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')];
  const t = H.resolveTabs(layouts.gradient, buttons, 'gradient', 'en');
  assert.equal(t.kind, 'switch');
  assert.equal(t.active, 0);
  assert.deepEqual(t.tabs.map((x) => x.label), ['Colours', 'Styles']);
  assert.equal(t.tabs[1].button, 1);          // clicar em "Styles" aperta o botão "Styles"
  assert.deepEqual(t.hidden, [1]);            // e ele some do rodapé
  const ptButtons = [btn('Aplicar', 'ok'), btn('Estilos'), btn('Voltar'), btn('Ajuda'), btn('Cancelar', 'cancel')];
  assert.equal(H.resolveTabs(layouts.gradient, ptButtons, 'gradient', 'pt').tabs[0].label, 'Cores');
  // no modo Estilos o botão que leva às Cores é o Voltar (que o loader mantém quando mode_back)
  const s = H.resolveTabs(layouts.gradient_styles, [btn('Apply', 'ok'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')], 'gradient_styles', 'en');
  assert.equal(s.active, 1);
  assert.deepEqual(s.hidden, [1]);
  assert.equal(s.tabs[0].button, 1);
  // sem o botão (loader antigo tirou o Voltar), sem id do layout, ou layout sem abas: nada de aba, botões no rodapé
  assert.equal(H.resolveTabs(layouts.gradient_styles, [btn('Apply', 'ok'), btn('Cancel', 'cancel')], 'gradient_styles', 'en'), null);
  assert.equal(H.resolveTabs(layouts.gradient, buttons, '', 'en'), null);
  assert.equal(H.resolveTabs(layouts.gradient, buttons, 'outro', 'en'), null);
  assert.equal(H.resolveTabs(layouts.shake, buttons, 'shake', 'en'), null);
  assert.equal(H.resolveTabs(layouts.gradient, [btn('Apply', 'ok'), btn('Help')], 'gradient', 'en'), null);   // falta o botão Estilos
  // Curves: Simples <-> Bézier
  const c = H.resolveTabs(layouts.curves, [btn('Apply', 'ok'), btn('Advanced'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')], 'curves', 'en');
  assert.deepEqual(c.hidden, [1]);
  const b = H.resolveTabs(layouts.curves_bezier, [btn('Apply', 'ok'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')], 'curves_bezier', 'en');
  assert.equal(b.active, 1);
});

test('abas locais (Rainbow Wave/Abstract): cada aba tem o seu botão de aplicar; o das outras abas some', () => {
  const buttons = [btn('Apply', 'ok'), btn('Abstract'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')];
  const t = H.resolveTabs(layouts.rainbow, buttons, 'rainbow', 'en');
  assert.equal(t.kind, 'local');
  assert.deepEqual(t.tabs.map((x) => x.apply), [0, 1]);
  assert.deepEqual(H.localHidden(t, 0), [1]);   // na aba Wave o "Abstract" some
  assert.deepEqual(H.localHidden(t, 1), [0]);   // na aba Abstract o "Apply" some
  assert.equal(H.resolveTabs(layouts.rainbow, [btn('Apply', 'ok'), btn('Cancel', 'cancel')], 'rainbow', 'en'), null);
  const p = H.buildPlan(layouts.rainbow, normalized('rainbow'), 'en');
  assert.deepEqual(p.sections.map((s) => s.tab), ['wave', 'wave', 'abstract', 'abstract', null]);
});

test('links: ligar a cor de entrada ou de saída liga Alpha/Cor; desligar não desliga', () => {
  const dlg = normalized('fadeworks');
  const plan = H.buildPlan(layouts.fadeworks, dlg, 'en');
  assert.ok(plan, 'o layout do Fadeworks tem que servir ao diálogo real');
  assert.ok(dlg.some((c) => c.name === 'alf' && c.cls === 'checkbox'), 'o diálogo tem o "alf" (Alpha/Colour)');
  assert.deepEqual(H.linkEffects(plan.links, 'crl', true), [{ set: 'alf', to: true }]);
  assert.deepEqual(H.linkEffects(plan.links, 'clr', true), [{ set: 'alf', to: true }]);
  assert.deepEqual(H.linkEffects(plan.links, 'crl', false), []);
  assert.deepEqual(H.linkEffects(plan.links, 'clr', false), []);
  assert.deepEqual(H.linkEffects(plan.links, 'alf', true), []);
  // simula o estado do diálogo: alf desligado -> liga crl -> alf liga; desliga crl -> alf continua ligado
  const state = { crl: false, clr: false, alf: false };
  const toggle = (n, v) => { state[n] = v; for (const e of H.linkEffects(plan.links, n, v)) state[e.set] = e.to; };
  toggle('crl', true); assert.equal(state.alf, true);
  toggle('crl', false); assert.equal(state.alf, true);
  state.alf = false; toggle('clr', true); assert.equal(state.alf, true);
  // um link com name que não existe no diálogo derruba o layout para o automático
  assert.equal(H.buildPlan({ ...layouts.fadeworks, links: [{ when: 'crl', is: true, set: 'fantasma', to: true }] }, dlg, 'en'), null);
});

test('prévia do gradiente: faixa na ordem e nos pontos do Lua, respeitando os interruptores', () => {
  const dlg = normalized('gradient');
  const plan = H.buildPlan(layouts.gradient, dlg, 'en');
  assert.ok(plan);
  assert.equal(plan.topPreviews.length, 3);
  assert.deepEqual(plan.topPreviews[0].colors.map((c) => c.name), ['p1_c1', 'p3_c1', 'p4_c1', 'p5_c1', 'p2_c1']);
  assert.deepEqual(plan.topPreviews[0].enabled.map(([c, s]) => [c.name, s.name]), [['p3_c1', 'use_p3'], ['p4_c1', 'use_p4'], ['p5_c1', 'use_p5']]);
  assert.equal(plan.topPreviews[1].when.name, 'target_c3');
  // CSS: duas cores = um trecho; o acgrad do Lua chega ao fim em 99% do trecho
  assert.equal(H.gradientCss(['#FF0000', '#0000FF']), 'linear-gradient(90deg, #FF0000 0%, #0000FF 99%, #0000FF 100%)');
  assert.equal(H.gradientCss(['#ff0000']), 'linear-gradient(90deg, #FF0000, #FF0000)');
  assert.equal(H.gradientCss([]), 'none');
  // três cores: os pontos ficam em 0, 50 e 100% (a letra k de n em k/(n-1))
  assert.match(H.gradientCss(['#FF0000', '#00FF00', '#0000FF']), /#FF0000 0%, #00FF00 49\.5%, #00FF00 50%, #0000FF 99\.5%, #0000FF 100%/);
  // paleta cíclica do Rainbow abstrato fecha na primeira cor, com trecho cheio
  assert.match(H.gradientCss(['#111111', '#222222'], { cycle: true, span: 1 }), /#111111 0%, #222222 50%, #222222 50%, #111111 100%, #111111 100%/);
});

const luajit = spawnSync('luajit', ['-v'], { encoding: 'utf8' });
test('prévia do gradiente: as cores batem com as que o tensho_gradient.lua gera numa linha de exemplo (3 cores)', { skip: luajit.status !== 0 && 'luajit não está no PATH' }, () => {
  const probe = path.join(here, '../../tools/lua-mock/gradient_probe.lua');
  const backend = process.env.TENSHO_BACKEND || 'E:\\Code\\Tensho Scripts\\Aegisub-TenshoScripts-Backend';
  for (const [hexes, n] of [[['#FF0000', '#00FF00', '#0000FF'], 7], [['#FF0000', '#00FF00', '#0000FF'], 12], [['#EC00FF', '#F7FF00'], 9], [['#102030', '#FFAA00', '#0EFF00', '#2100FF', '#FFFFFF'], 17]]) {
    const r = spawnSync('luajit', [probe, backend, hexes.join(','), String(n)], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const lua = r.stdout.trim().split(/\r?\n/).map((l) => l.split(' ')[1]);
    assert.equal(lua.length, n);
    lua.forEach((got, k) => {
      const want = H.gradientAt(hexes, k / (n - 1)).map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
      assert.equal(got.slice(1), want, `${hexes.join('>')} n=${n} letra ${k}`);
    });
  }
});

test('curva: progresso nos extremos, monotonia e predefinições', () => {
  const presets = layouts.curves_bezier.sections[0].rows[0].presets;
  assert.equal(presets.length, 8);
  const names = presets.map((p) => p.label.en);
  assert.deepEqual(names.slice(0, 4), ['Linear', 'Ease in', 'Ease out', 'Ease in-out']);
  for (const p of presets) {
    const [x1, y1, x2, y2] = p.v;
    assert.equal(H.bezierY(0, x1, y1, x2, y2), 0, p.label.en);
    assert.equal(H.bezierY(1, x1, y1, x2, y2), 1, p.label.en);
    assert.ok(x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1, 'x das alças em 0..1: ' + p.label.en);
    // x(t) cresce sempre: o tempo nunca anda para trás (com x1, x2 em 0..1 isso vale)
    let prev = -1;
    for (let t = 0; t <= 1.0001; t += 0.01) { const x = H.bez(t, x1, x2); assert.ok(x >= prev - 1e-12, p.label.en); prev = x; }
  }
  // linear: y = x
  for (let x = 0; x <= 1; x += 0.1) assert.ok(Math.abs(H.bezierY(x, 0, 0, 1, 1) - x) < 1e-6);
  // ease-in-out é simétrico em torno de (0.5, 0.5) e lento no começo e no fim
  const eio = [0.42, 0, 0.58, 1];
  assert.ok(Math.abs(H.bezierY(0.5, ...eio) - 0.5) < 1e-6);
  assert.ok(H.bezierY(0.1, ...eio) < 0.1 && H.bezierY(0.9, ...eio) > 0.9);
  // ease-in fica abaixo da diagonal, ease-out acima; os "fortes" com back passam de 1
  assert.ok(H.bezierY(0.5, 0.42, 0, 1, 1) < 0.5);
  assert.ok(H.bezierY(0.5, 0, 0, 0.58, 1) > 0.5);
  assert.ok(H.bezierY(0.7, 0.34, 1.56, 0.64, 1) > 1);
  // y monótono para as curvas sem overshoot
  for (const v of [[0.42, 0, 1, 1], [0, 0, 0.58, 1], [0.42, 0, 0.58, 1], [0.95, 0.05, 0.795, 0.035], [0.19, 1, 0.22, 1]]) {
    let prev = -1;
    for (let x = 0; x <= 1.0001; x += 0.01) { const y = H.bezierY(x, ...v); assert.ok(y >= prev - 1e-9, v.join()); prev = y; }
  }
  // valores conhecidos (css cubic-bezier(0.25,0.1,0.25,1) em x=0.5 ~ 0.8024)
  assert.ok(Math.abs(H.bezierY(0.5, 0.25, 0.1, 0.25, 1) - 0.80240) < 1e-3);
});

test('curva: texto de 4 números (ida e volta) e interpolação das predefinições', () => {
  assert.deepEqual(H.parseCurve('0.42, 0, 0.58, 1'), [0.42, 0, 0.58, 1]);
  assert.deepEqual(H.parseCurve('cubic-bezier(0.25, 0.1, 0.25, 1)'), [0.25, 0.1, 0.25, 1]);
  assert.deepEqual(H.parseCurve('0.42 0 0.58 1'), [0.42, 0, 0.58, 1]);        // só espaços também vale
  assert.deepEqual(H.parseCurve('2, 5, -3, 9'), [1, 1.6, 0, 1.6]);           // x em 0..1, y no limite do gráfico
  assert.equal(H.parseCurve('1, 2, 3'), null);
  assert.equal(H.parseCurve('a, b, c, d'), null);
  assert.equal(H.fmtCurve([0.42, 0, 0.58, 1]), '0.42, 0, 0.58, 1');
  assert.deepEqual(H.parseCurve(H.fmtCurve([0.68, -0.55, 0.26, 1.55])), [0.68, -0.55, 0.26, 1.55]);
  assert.deepEqual(H.lerpCurve([0, 0, 1, 1], [0.5, 0.5, 0.5, 0.5], 0.5), [0.25, 0.25, 0.75, 0.75]);
  assert.equal(H.bezierY(1, 0.23, 1, 0.32, 1), 1);                           // a curva da animação de 180 ms
});

test('curva: o layout aplicado ao diálogo do Curves devolve os 4 números e esconde o preset manual', () => {
  const dlg = normalized('curves_bezier');
  const plan = H.buildPlan(layouts.curves_bezier, dlg, 'en');
  assert.ok(plan);
  const item = plan.sections[0].items[0];
  assert.equal(item.kind, 'curve');
  assert.deepEqual(item.controls.map((c) => c.name), ['bx1', 'by1', 'bx2', 'by2']);
  assert.deepEqual(item.hide.map((h) => [h.control.name, h.mode]), [['preset', 'first']]);
  assert.equal(H.buildPlan({ sections: [{ rows: [{ type: 'curve', names: ['bx1', 'by1', 'bx2', 'sumiu'] }] }] }, dlg, 'en'), null);
});

/* ---------- etapa 2.9: Lembrar último no rodapé, famílias de layout, modos (Glitch), prévia em loop, quadro do vídeo ---------- */

test('2.9 Lembrar último: achado pelo rótulo ou pelo nome em todas as ferramentas, sem pegar outro checkbox', () => {
  const want = { fadeworks: 'rem', shake: 'rem_sk', transform: 'rem_transform', textfx: 'rem', gradient: 'rem_gradient', curves: 'rem', rainbow: 'rem',
    glitch: 'rem_glitch', karafx: 'rem_kfx', counter: 'rem_ctr', flashes: 'rem_flashes', colortrack: 'rem_trk', translator: 'rem_trad' };
  for (const [id, name] of Object.entries(want)) {
    const c = H.findRemember(normalized(id));
    assert.ok(c, id + ': tem Lembrar último');
    assert.equal(c.name, name, id);
  }
  assert.equal(H.findRemember(normalized('curves_bezier')), null);   // o diálogo Bézier não tem
  // pelo rótulo (pt) mesmo com outro nome, e checkbox comum não conta
  assert.equal(H.findRemember([{ cls: 'checkbox', name: 'x', label: 'Lembrar Último' }]).name, 'x');
  assert.equal(H.findRemember([{ cls: 'checkbox', name: 'remover', label: 'Outro' }]), null);
  assert.equal(H.findRemember([{ cls: 'edit', name: 'rem', label: '' }]), null);
});

test('2.9 Lembrar último: todo layout com sections o põe no rodapé (plan.remember), incluindo os sem `remember` declarado', () => {
  for (const id of Object.keys(layouts)) {
    if (layouts[id].auto || !normalized(id).some((c) => H.findRemember([c]))) continue;
    const plan = H.buildPlan(layouts[id], normalized(id), 'en');
    assert.ok(plan.remember, id + ': rodapé');
    assert.equal(plan.remember, H.findRemember(normalized(id)).constructor === Object ? plan.remember : null);
    assert.ok(!plan.extras.includes(plan.remember) && !plan.sections.some((sec) => sec.items.some((it) => it.control === plan.remember)), id + ': não duplica');
  }
  // layout sem `remember`: o kit acha o controle sozinho
  const lay = { sections: [{ rows: ['amp_x'] }] };
  assert.equal(H.buildPlan(lay, normalized('shake'), 'en').remember.name, 'rem_sk');
});

test('2.9 famílias: o Lua não diz o modo, então o kit escolhe pelo layout que serve aos controles (Gradient e Curves)', () => {
  const pick = (dlg, id) => H.pickPlan(layouts, id, '', normalized(dlg), 'en');
  assert.equal(pick('gradient', 'gradient').id, 'gradient');
  assert.equal(pick('gradient_styles', 'gradient').id, 'gradient_styles');   // o loader manda o id da ferramenta, não o do modo
  assert.equal(pick('curves', 'curves').id, 'curves');
  assert.equal(pick('curves_bezier', 'curves').id, 'curves_bezier');
  assert.equal(pick('curves_bezier', 'curves_bezier').id, 'curves_bezier');
  // ferramenta sem família cujo layout não serve: automático (null)
  assert.equal(H.pickPlan(layouts, 'shake', '', normalized('transform'), 'en'), null);
  // layout `auto` devolve plano nulo mas com o layout (loop e Lembrar último)
  const k = H.pickPlan(layouts, 'karafx', '', normalized('karafx'), 'en');
  assert.equal(k.plan, null);
  assert.equal(k.layout.loop, true);
  // a aba ativa é a do layout escolhido: no diálogo de Estilos as abas reconhecem "Estilos" como ativa e o Voltar como a aba Cores
  const bs = [btn('Apply', 'ok'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')];
  const t = H.resolveTabs(pick('gradient_styles', 'gradient').layout, bs, pick('gradient_styles', 'gradient').id, 'en');
  assert.equal(t.active, 1);
  assert.deepEqual(t.tabs.map((x) => x.button), [1, -1]);
});

test('2.9 Voltar: escondido pelo kit, a não ser que seja a aba de um modo; abas declaradas e não reconhecidas o devolvem ao rodapé', () => {
  const cores = [btn('Apply', 'ok'), btn('Styles'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')];
  const tabsCores = H.resolveTabs(layouts.gradient, cores, 'gradient', 'en');
  assert.deepEqual([...H.hiddenButtons(cores, 'Back', tabsCores, null, false, -1)].sort(), [1, 2]);   // Estilos vira aba, Voltar (do menu) some
  const estilos = [btn('Apply', 'ok'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')];
  const tabsEst = H.resolveTabs(layouts.gradient_styles, estilos, 'gradient_styles', 'en');
  assert.deepEqual([...H.hiddenButtons(estilos, 'Back', tabsEst, null, false, -1)], [1]);              // o Voltar É a aba Cores: some do rodapé do mesmo jeito
  assert.deepEqual([...H.hiddenButtons(estilos, 'Back', null, null, true, -1)], []);                    // abas não reconhecidas: Voltar no rodapé
  assert.deepEqual([...H.hiddenButtons(estilos, '', null, null, false, -1)], []);                       // loader antigo (sem `back`): nada muda
  const sk = [btn('Apply', 'ok'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')];
  assert.deepEqual([...H.hiddenButtons(sk, 'Back', null, null, false, -1)], [1]);                       // ferramenta comum: só o Voltar
  assert.deepEqual(H.backButtons(sk, 'Voltar'), []);
});

test('2.9 Glitch: dropdown de modo no lugar de Karaoke/KReverso, mapeado para o botão certo, com "Centralizar karaoke" só nos dois', () => {
  const plan = H.buildPlan(layouts.glitch, normalized('glitch'), 'en');
  assert.ok(plan);
  const en = [btn('Apply', 'ok'), btn('Karaoke'), btn('ReverseK'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')];
  const m = H.resolveModes(plan.modes, en, 'en');
  assert.deepEqual(m.options.map((o) => o.label), ['Default', 'Karaoke', 'ReverseK']);
  assert.deepEqual(m.options.map((o) => o.button), [0, 1, 2]);     // Aplicar, Karaoke, ReverseK (a mesma ordem do botão no Lua)
  assert.deepEqual(m.hidden, [1, 2]);                              // os dois botões de modo somem do rodapé
  assert.equal(m.apply, 0);
  const pt = [btn('Aplicar', 'ok'), btn('Karaoke'), btn('KReverso'), btn('Voltar'), btn('Ajuda'), btn('Cancelar', 'cancel')];
  const mp = H.resolveModes(plan.modes, pt, 'pt');
  assert.deepEqual(mp.options.map((o) => [o.label, o.button]), [['Padrão', 0], ['Karaoke', 1], ['ReverseK', 2]]);
  // sem um dos botões (loader/Lua diferente): não inventa, os botões ficam no rodapé
  assert.equal(H.resolveModes(plan.modes, [btn('Apply', 'ok'), btn('Karaoke')], 'en'), null);
  // "Centralizar karaoke" (del_syls) só aparece em Karaoke (1) e ReverseK (2)
  const del = plan.sections.flatMap((s) => s.items).find((it) => it.control && it.control.name === 'del_syls');
  assert.deepEqual([0, 1, 2].map((i) => H.modeShows(del.mode, i)), [false, true, true]);
  assert.equal(H.modeShows(null, 0), true);
  // Voltar + modos: o Aplicar no modo ReverseK aperta o botão ReverseK (index 2) e os outros ficam escondidos
  assert.deepEqual([...H.hiddenButtons(en, 'Back', null, m, false, -1)].sort(), [1, 2, 3]);
  assert.equal(H.modeShows([1, 2], 3), false);
});

test('2.9 layouts: a prévia em loop está nas ferramentas pedidas e só nelas; Tradutor e Color Tracker sem prévia em loop', () => {
  // 2.10: o Gradient (Cores e Estilos) ganha a prévia do texto renderizado
  // 2.11: o Counter pede só o que é novo (`loop: { only_new: true }`): continua sendo uma prévia em loop
  for (const id of ['glitch', 'karafx', 'rainbow', 'shake', 'transform', 'textfx', 'flashes', 'counter', 'gradient', 'gradient_styles']) assert.ok(H.loopOpts(layouts[id]).on, id);
  for (const id of ['colortrack', 'translator', 'curves', 'curves_bezier', 'fadeworks']) assert.ok(!layouts[id].loop, id);
});

test('2.10 Rainbow: os alvos de cor trazem o rótulo completo (pt e en), no lugar de "\\", "\\3", "\\4"', () => {
  for (const [lang, want] of [['en', ['Primary (\\1c)', 'Outline (\\3c)', 'Shadow (\\4c)']], ['pt', ['Primária (\\1c)', 'Borda (\\3c)', 'Sombra (\\4c)']]]) {
    const plan = H.buildPlan(layouts.rainbow, normalized('rainbow'), lang);
    const pair = plan.sections.find((x) => x.items.some((i) => i.kind === 'pair' && i.controls[0].name === 'target_c1')).items[0];
    assert.deepEqual(pair.labels, want, lang);
  }
});

test('2.10 Gradient: as faixas de cor continuam como linha fina junto da prévia do texto', () => {
  assert.ok(H.buildPlan(layouts.gradient, normalized('gradient'), 'en').topPreviews.length >= 1);
  assert.ok(H.buildPlan(layouts.gradient_styles, normalized('gradient_styles'), 'en').topPreviews.length >= 1);
});

test('2.9 Rainbow: os alvos de cor ficam lado a lado numa linha (um par sem setas), não empilhados', () => {
  const plan = H.buildPlan(layouts.rainbow, normalized('rainbow'), 'en');
  const sec = plan.sections.find((s) => s.title === 'Colour targets');
  assert.equal(sec.items.length, 1);
  assert.equal(sec.items[0].kind, 'pair');
  assert.deepEqual(sec.items[0].controls.map((c) => c.name), ['target_c1', 'target_c3', 'target_c4']);
  assert.equal(sec.items[0].arrow, false);
});

test('2.9 Curves: o gráfico vem no topo das duas abas (Bézier e easing do modo simples) e o Bézier usa só os campos que o Lua já tem', () => {
  const simple = H.buildPlan(layouts.curves, normalized('curves'), 'en');
  assert.equal(simple.sections[0].items[0].kind, 'ease');
  assert.deepEqual(simple.sections[0].items[0].controls.map((c) => c.name), ['ease_mode', 'use_cubic']);
  assert.equal(simple.remember.name, 'rem');
  const bez = H.buildPlan(layouts.curves_bezier, normalized('curves_bezier'), 'en');
  assert.equal(bez.sections[0].items[0].kind, 'curve');
  assert.deepEqual(bez.sections[0].items[0].controls.map((c) => c.name), ['bx1', 'by1', 'bx2', 'by2']);
  // o Lua (1.0.2) não manda o layout do modo: com o id da ferramenta o Bézier ainda aparece com o gráfico
  assert.equal(H.pickPlan(layouts, 'curves', '', normalized('curves_bezier'), 'en').plan.sections[0].items[0].kind, 'curve');
  // as mesmas contas do Lua (private_interpolate_ease)
  const f = (i, c, t) => H.easeFn(i, c)(t);
  assert.equal(f(0, false, 0.3), 0.3);
  assert.equal(f(1, false, 0.5), 0.25);
  assert.equal(f(1, true, 0.5), 0.125);
  assert.equal(f(2, false, 0.5), 0.75);
  assert.ok(Math.abs(f(2, true, 0.5) - 0.875) < 1e-12);
  assert.equal(f(3, false, 0.25), 0.125);
  assert.equal(f(3, false, 0.75), 0.875);
  assert.equal(f(3, true, 0.25), 4 * 0.25 ** 3);
  assert.ok(Math.abs(f(3, true, 0.75) - (1 - ((-2 * 0.75 + 2) ** 3) / 2)) < 1e-12);
  for (const i of [0, 1, 2, 3]) for (const c of [false, true]) { assert.equal(f(i, c, 0), 0); assert.ok(Math.abs(f(i, c, 1) - 1) < 1e-12); }
});

test('2.9 Gradient Estilos: a faixa de prévia lê as cores dos estilos escolhidos (A, C se ligado, B)', () => {
  const plan = H.buildPlan(layouts.gradient_styles, normalized('gradient_styles'), 'en');
  assert.equal(plan.topPreviews.length, 3);   // 2.11: primária, borda e sombra
  const pv = plan.topPreviews[0];
  assert.deepEqual(pv.colors.map((c) => c.name), ['s1', 's3', 's2']);
  assert.equal(pv.styleKey, 'c1');
  assert.deepEqual(pv.enabled.map(([c, s]) => [c.name, s.name]), [['s3', 'use_s3']]);
  assert.equal(pv.when.name, 't_colors');
  assert.ok(H.layoutNames(layouts.gradient_styles).includes('s3'));
});

test('2.9 Color Tracker: o layout põe a imagem ao lado de X e Y; o clique vira coordenada do script e a mira volta para o mesmo ponto', () => {
  const plan = H.buildPlan(layouts.colortrack, normalized('colortrack'), 'en');
  const fr = plan.sections[0].items[0];
  assert.equal(fr.kind, 'frame');
  assert.deepEqual([fr.cx.name, fr.cy.name], ['pixX', 'pixY']);
  assert.deepEqual(fr.fields.map((f) => f.control.name), ['pixX', 'pixY']);
  assert.equal(plan.remember.name, 'rem_trk');
  // imagem de 250x141 px mostrando um script 1920x1080
  assert.deepEqual(H.framePoint(125, 70.5, 250, 141, 1920, 1080), [960, 540]);
  assert.deepEqual(H.framePoint(0, 0, 250, 141, 1920, 1080), [0, 0]);
  assert.deepEqual(H.framePoint(300, 200, 250, 141, 1920, 1080), [1920, 1080]);   // fora da imagem: cola na borda
  assert.equal(H.framePoint(10, 10, 0, 0, 1920, 1080), null);
  const [px, py] = H.framePercent(960, 540, 1920, 1080);
  assert.deepEqual([px, py], [50, 50]);
  const back = H.framePoint((px / 100) * 250, (py / 100) * 141, 250, 141, 1920, 1080);
  assert.deepEqual(back, [960, 540]);
});

test('2.9 prévia em loop: quadro do instante (loop), com período e contagem arbitrários', () => {
  assert.equal(H.loopIndex(0, 1000, 10), 0);
  assert.equal(H.loopIndex(999, 1000, 10), 9);
  assert.equal(H.loopIndex(1000, 1000, 10), 0);          // volta ao começo
  assert.equal(H.loopIndex(2550, 1000, 10), 5);
  assert.equal(H.loopIndex(-100, 1000, 10), 9);          // tempo antes do início não quebra
  assert.equal(H.loopIndex(5, 1000, 0), 0);
  assert.equal(H.loopIndex(5, 0, 10), 0);
});

test('2.9 layouts: todo layout citado existe como arquivo, com id igual ao nome, e o do Color Tracker/Glitch/Counter/Karaoke FX/Flashes/Tradutor entrou', () => {
  for (const id of ['glitch', 'karafx', 'counter', 'flashes', 'colortrack', 'translator']) assert.ok(layouts[id], 'falta o layout ' + id);
  for (const id of Object.keys(layouts)) assert.ok(dialogs[id], 'falta o fixture ' + id);
});

/* ---------- etapa 2.11: colunas, interruptor que vira botão, aviso de karaokê, lupa, só o que é novo ---------- */

test('2.11 colunas: seções com `col` seguidas formam um bloco; as outras ficam na largura toda; trilhas de coluna', () => {
  const mk = (t, col) => ({ title: t, col });
  const blocks = H.groupColumns([mk('A'), mk('B', 0), mk('C', 0), mk('D', 1), mk('E', 1), mk('F'), mk('G', 1), mk('H', 0)]);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0].sec.title, 'A');
  assert.deepEqual(blocks[1].cols.map((c) => c.map((s) => s.title)), [['B', 'C'], ['D', 'E']]);
  assert.equal(blocks[2].sec.title, 'F');
  assert.deepEqual(blocks[3].cols.map((c) => c.map((s) => s.title)), [['H'], ['G']]);   // a ordem das colunas vem do `col`, não da ordem das seções
  assert.deepEqual(H.groupColumns([mk('X', 1)])[0].cols.map((c) => c.length), [0, 1]);   // coluna 0 vazia, sem buraco no vetor
  assert.deepEqual(H.groupColumns([]), []);
  assert.deepEqual(H.columnTracks(['auto', '1fr'], 2), ['auto', 'minmax(0, 1fr)']);
  assert.deepEqual(H.columnTracks(null, 2), ['minmax(0, 1fr)', 'minmax(0, 1fr)']);
  assert.deepEqual(H.columnTracks(['320px'], 2), ['320px', 'minmax(0, 1fr)']);
  assert.deepEqual(H.columnTracks(['2fr', '1fr'], 2), ['minmax(0, 2fr)', 'minmax(0, 1fr)']);
});

test('2.11 Glitch: duas colunas (tipo e tamanhos à esquerda; variações e cores à direita), todos os controles continuam no plano', () => {
  const plan = H.buildPlan(layouts.glitch, normalized('glitch'), 'en');
  assert.ok(plan);
  assert.deepEqual(plan.sections.map((s) => [s.title, s.col]), [['Effect', 0], ['Type', 0], ['Variations', 1], ['Colours', 1]]);
  assert.deepEqual(plan.columns, ['1fr', '1fr']);
  const blocks = H.groupColumns(plan.sections);
  assert.equal(blocks.length, 1);
  assert.deepEqual(blocks[0].cols.map((c) => c.map((s) => s.title)), [['Effect', 'Type'], ['Variations', 'Colours']]);
  // os 4 interruptores de variação são uma linha só (ocupam 2 linhas visuais em vez de 4)
  const vars = plan.sections.find((s) => s.title === 'Variations');
  assert.equal(vars.items.length, 1);
  assert.deepEqual(vars.items[0].controls.map((c) => c.name), ['bold', 'italic', 'random_font', 'chaos_sym']);
  assert.equal(plan.extras.length, 0);   // nada ficou de fora
  assert.ok(plan.remember && plan.remember.name === 'rem_glitch');
});

test('2.11 Curves simples: gráfico à esquerda e opções à direita (colunas auto + 1fr)', () => {
  const plan = H.buildPlan(layouts.curves, normalized('curves'), 'en');
  assert.deepEqual(plan.sections.map((s) => s.col), [0, 1, 1]);
  assert.deepEqual(H.columnTracks(plan.columns, 2), ['auto', 'minmax(0, 1fr)']);
  assert.equal(plan.sections[0].items[0].kind, 'ease');
  assert.equal(plan.remember.name, 'rem');
});

test('2.11 ReverseK vira interruptor: o botão some do rodapé; ligado, Aplicar devolve o botão ReverseK; desligado, Aplicar', () => {
  const bs = [btn('Apply', 'ok'), btn('ReverseK'), btn('Back'), btn('Help'), btn('Cancel', 'cancel')];
  const t = H.resolveToggles(layouts.karafx.toggles, bs, 'en');
  assert.equal(t.length, 1);
  assert.deepEqual([t[0].id, t[0].label, t[0].button], ['rev', 'ReverseK', 1]);
  assert.ok(t[0].hint.length > 5);
  assert.deepEqual([...H.hiddenButtons(bs, 'Back', null, null, false, -1, t.map((x) => x.button))].sort(), [1, 2]);   // ReverseK e Voltar
  assert.equal(H.toggleTarget(t, [true], 0, 0), 1);     // Aplicar com ReverseK ligado = clicar ReverseK
  assert.equal(H.toggleTarget(t, [false], 0, 0), 0);    // desligado: Aplicar
  assert.equal(H.toggleTarget(t, [true], 0, 4), 4);     // Cancelar continua cancelando
  assert.equal(H.toggleTarget(t, [true], 0, 3), 3);     // Ajuda também
  // português: o Lua manda o mesmo rótulo
  const pt = [btn('Aplicar', 'ok'), btn('ReverseK'), btn('Voltar'), btn('Ajuda'), btn('Cancelar', 'cancel')];
  assert.equal(H.resolveToggles(layouts.karafx.toggles, pt, 'pt')[0].button, 1);
  // sem o botão no diálogo (Lua diferente): nada vira interruptor e nenhum botão some
  assert.deepEqual(H.resolveToggles(layouts.karafx.toggles, [btn('Apply', 'ok'), btn('Cancel', 'cancel')], 'en'), []);
  assert.deepEqual(H.resolveToggles(undefined, bs, 'en'), []);
  // o Karaoke FX continua com layout automático
  assert.equal(layouts.karafx.auto, true);
});

test('2.11 ReverseK lembrado pelo kit: só com o "Lembrar último" ligado', () => {
  const key = H.memoKey('karafx', 'rev');
  assert.equal(key, 'toggle:karafx:rev');
  assert.equal(H.toggleInitial({ [key]: '1' }, key, true), true);      // lembrar ligado + guardado ligado: abre ligado
  assert.equal(H.toggleInitial({ [key]: '1' }, key, false), false);    // lembrar desligado: abre desligado
  assert.equal(H.toggleInitial({}, key, true), false);                 // nada guardado
  assert.equal(H.toggleInitial(null, key, true), false);
  assert.equal(H.toggleStore(true, true), '1');
  assert.equal(H.toggleStore(true, false), '0');                       // sem lembrar, desliga o que estava guardado
  assert.equal(H.toggleStore(false, true), '0');
});

test('2.11 Rainbow: aviso de karaokê quando a seleção tem \\k (o C++ manda `karaoke` no diálogo), em pt e en', () => {
  const w = layouts.rainbow.warn;
  assert.ok(Array.isArray(w) && w.length === 1 && w[0].when === 'karaoke');
  assert.deepEqual(H.warnList(layouts.rainbow, { karaoke: true }, 'pt').map((x) => x.text), [w[0].text.pt]);
  assert.ok(/\\k/.test(w[0].text.pt) && /\\k/.test(w[0].text.en));
  assert.deepEqual(H.warnList(layouts.rainbow, { karaoke: true }, 'en').map((x) => x.text), [w[0].text.en]);
  assert.deepEqual(H.warnList(layouts.rainbow, { karaoke: false }, 'en'), []);
  assert.deepEqual(H.warnList(layouts.rainbow, {}, 'en'), []);
  assert.deepEqual(H.warnList(layouts.shake, { karaoke: true }, 'en'), []);   // outras ferramentas não avisam
});

test('2.11 Gradient Estilos: faixas da primária, da borda (\\3c) e da sombra (\\4c) dos estilos escolhidos', () => {
  const plan = H.buildPlan(layouts.gradient_styles, normalized('gradient_styles'), 'en');
  assert.equal(plan.topPreviews.length, 3);
  assert.deepEqual(plan.topPreviews.map((p) => p.styleKey), ['c1', 'c3', 'c4']);
  for (const pv of plan.topPreviews) {
    assert.deepEqual(pv.colors.map((c) => c.name), ['s1', 's3', 's2']);   // A, C (se ligado), B
    assert.deepEqual(pv.enabled.map(([c, s]) => [c.name, s.name]), [['s3', 'use_s3']]);
    assert.equal(pv.when.name, 't_colors');
    assert.ok(pv.caption.length > 3);
  }
  assert.ok(/\\3c/.test(plan.topPreviews[1].caption) && /\\4c/.test(plan.topPreviews[2].caption));
});

test('2.11 Counter: a prévia pede só o que é novo (loop { only_new })', () => {
  assert.deepEqual(H.loopOpts(layouts.counter), { on: true, onlyNew: true });
  assert.deepEqual(H.loopOpts(layouts.shake), { on: true, onlyNew: false });
  assert.deepEqual(H.loopOpts(layouts.colortrack), { on: false, onlyNew: false });
  assert.deepEqual(H.loopOpts(null), { on: false, onlyNew: false });
});

test('2.11 lupa do Color Tracker: o pixel central da grade 11 x 11 a 8x', () => {
  assert.deepEqual(H.zoomCenter(11, 8), { x: 40, y: 40, w: 8 });
  assert.deepEqual(H.zoomCenter(5, 10), { x: 20, y: 20, w: 10 });
  const plan = H.buildPlan(layouts.colortrack, normalized('colortrack'), 'en');
  assert.equal(plan.sections[0].items[0].kind, 'frame');   // a lupa nasce da linha `frame` (cena + X/Y)
});

test('2.11 Curves Bézier: o layout continua com o gráfico e os 4 campos (a disposição é do CSS)', () => {
  const plan = H.buildPlan(layouts.curves_bezier, normalized('curves_bezier'), 'en');
  assert.equal(plan.sections[0].items[0].kind, 'curve');
  assert.equal(plan.sections[0].items[0].presets.length, 8);
});

test('2.12: Lembrar ultimo compartilhado do Curves (estado e curva guardados pelo kit)', () => {
  assert.equal(H.memoRemInitial({}, 'remember:curves'), true);          // nada guardado: ligado, como o Lua da aba Simples
  assert.equal(H.memoRemInitial({ 'remember:curves': '0' }, 'remember:curves'), false);
  assert.equal(H.memoRemInitial({ 'remember:curves': '1' }, 'remember:curves'), true);
  assert.deepEqual(H.memoCurveParse('0.1,-0.55,0.9,1.55'), [0.1, -0.55, 0.9, 1.55]);
  assert.equal(H.memoCurveParse('1,2,3'), null);
  assert.equal(H.memoCurveParse('a,b,c,d'), null);
  assert.equal(H.memoCurveParse(undefined), null);
  assert.equal(H.memoCurveFormat([0.42, 0, 0.58, 1]), '0.42,0,0.58,1');
  assert.equal(layouts.curves_bezier.memo_remember.key, layouts.curves.memo_remember.key);   // as duas abas usam a mesma chave
  assert.deepEqual(layouts.curves_bezier.memo_remember.defaults, [0.42, 0, 0.58, 1]);
});

test('2.12: faixa vertical do grafico Bezier acompanha a curva', () => {
  const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
  assert.ok(near(H.curveYRange([0, 0, 1, 1]), [-0.08, 1.08]));          // Linear
  assert.ok(near(H.curveYRange([0.42, 0, 0.58, 1]), [-0.08, 1.08]));    // Ease in-out
  assert.ok(near(H.curveYRange([0.34, 1.56, 0.64, 1]), [-0.08, 1.64])); // Back out: so cresce para cima
});

// O exe embute ui_kit_data.inc, nao os arquivos da pasta: sem rodar o generate.py, a mudanca nao chega ao usuario.
test('ui_kit_data.inc esta em dia com kit.js, kit.css, preview.lua e os layouts', () => {
  const dir = new URL('../../aegisub/src/tensho/', import.meta.url);
  const inc = readFileSync(new URL('ui_kit_data.inc', dir), 'utf8');
  const embedded = (ident) => {
    const m = inc.match(new RegExp(`kUiKit_${ident}\\[\\] = \\{([\\s\\S]*?)\\s0\\};`));
    return Buffer.from(m[1].split(',').map((x) => x.trim()).filter(Boolean).map(Number)).toString('utf8');
  };
  const file = (f) => readFileSync(new URL('ui-kit/' + f, dir), 'utf8').replace(/\r\n/g, '\n');
  for (const f of ['index.html', 'kit.css', 'kit.js', 'preview.lua'])
    assert.ok(embedded(f.replace('.', '_')) === file(f), `${f} mudou: rode python aegisub/src/tensho/ui-kit/generate.py`);
  const layouts = JSON.parse(embedded('layouts_js').replace(/^window\.__tensho_layouts = /, '').replace(/;\n$/, ''));
  for (const f of readdirSync(new URL('ui-kit/layouts/', dir)).filter((x) => x.endsWith('.json')))
    assert.deepEqual(layouts[f.replace('.json', '')], JSON.parse(file('layouts/' + f)), `${f} mudou: rode o generate.py`);
});
