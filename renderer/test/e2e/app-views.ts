/**
 * Teste da página do companion fora do WebView: abre `vite preview` (dist-app) no Edge,
 * carrega calibracao.mp4 + calibracao.ytt, exercita os controles de tempo e as teclas,
 * e salva um screenshot de cada visão em reference-kit/out/app-views/.
 * Uso: npm run build:app && npx vite preview --config vite.app.config.ts --port 4178 --strictPort &
 *      APP_URL=http://127.0.0.1:4178/ npx tsx test/e2e/app-views.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { KIT, OUT } from '../fidelity/common';

const URL_ = process.env.APP_URL ?? 'http://127.0.0.1:4178/';
const SHOTS = path.join(OUT, 'app-views');
fs.mkdirSync(SHOTS, { recursive: true });

const results: { name: string; ok: boolean; info: string }[] = [];
const check = (name: string, ok: boolean, info = ''): void => {
  results.push({ name, ok, info });
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${info ? '  -> ' + info : ''}`);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 940 } });
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) errors.push(m.text()); }); // 404 = favicon
await page.goto(URL_);
await page.setInputFiles('#file-video', path.join(OUT, 'calibracao.mp4'));
await page.setInputFiles('#file-ytt', path.join(KIT, 'calibracao.ytt'));
await page.waitForFunction(() => { const v = document.querySelector('video') as HTMLVideoElement; return v.readyState >= 2 && v.duration > 10; });
await page.evaluate(() => (document.querySelector('video') as HTMLVideoElement).muted = true);

const st = () => page.evaluate(() => (window as any).__tensho.state);
const waitSeek = async (): Promise<void> => { await page.waitForTimeout(350); };
const fps = 30000 / 1001;

// --- tempo digitado ---
await page.click('#time');
await page.keyboard.type('0:30.00');
await page.keyboard.press('Enter');
await waitSeek();
let s = await st();
check('tempo digitado 0:30.00', Math.abs(s.t - 30) < 0.05, `t=${s.t}`);
await page.click('#time');
await page.keyboard.type('600');
await page.keyboard.press('Enter');
await waitSeek();
s = await st();
check('número de frame 600', Math.abs(s.t - 600 / fps) < 0.05, `t=${s.t.toFixed(3)} esperado ${(600 / fps).toFixed(3)}`);
// digitar no campo não aciona atalhos (a tecla 1..7 e a barra de espaço)
await page.click('#time');
await page.keyboard.type('4 r');
check('campo de tempo não rouba teclas', (await st()).view === 'desktop' && !(await st()).loopOn);
await page.keyboard.press('Escape');

// --- quadro a quadro e saltos ---
await page.evaluate(() => (document.querySelector('video') as HTMLVideoElement).pause());
await page.evaluate(() => (window as any).__tensho.state);
await page.click('#time'); await page.keyboard.type('0:30.00'); await page.keyboard.press('Enter'); await waitSeek();
const t0 = (await st()).t;
await page.keyboard.press('ArrowRight'); await waitSeek();
let t1 = (await st()).t;
check('seta direita = +1 frame', Math.abs(t1 - t0 - 1 / fps) < 0.012, `delta=${(t1 - t0).toFixed(4)}`);
await page.keyboard.press('ArrowLeft'); await waitSeek();
check('seta esquerda = -1 frame', Math.abs((await st()).t - t0) < 0.012, `t=${(await st()).t.toFixed(4)}`);
await page.keyboard.press('Period'); await waitSeek();
check('. = +1 frame', Math.abs((await st()).t - t0 - 1 / fps) < 0.012);
await page.keyboard.press('Comma'); await waitSeek();
await page.keyboard.press('Shift+ArrowRight'); await waitSeek();
check('Shift+seta direita = +5 s', Math.abs((await st()).t - t0 - 5) < 0.05, `t=${(await st()).t.toFixed(3)}`);
await page.keyboard.press('Shift+ArrowLeft'); await waitSeek();
check('Shift+seta esquerda = -5 s', Math.abs((await st()).t - t0) < 0.05);
await page.keyboard.press('l'); await waitSeek();
check('L = +5 s', Math.abs((await st()).t - t0 - 5) < 0.05);
await page.keyboard.press('j'); await waitSeek();
check('J = -5 s', Math.abs((await st()).t - t0) < 0.05);
await page.keyboard.press('Control+ArrowRight'); await waitSeek();
s = await st();
check('Ctrl+seta direita = próxima legenda', s.t > t0 + 0.05 && s.t < t0 + 4.2, `t=${s.t.toFixed(3)} (de ${t0.toFixed(3)})`);
await page.keyboard.press('Control+ArrowLeft'); await waitSeek();
s = await st();
check('Ctrl+seta esquerda = legenda anterior', s.t < t0 + 0.05, `t=${s.t.toFixed(3)}`);
await page.click('#nextSub'); await waitSeek();
const afterBtn = (await st()).t;
await page.click('#prevSub'); await waitSeek();
check('botões |< Leg / Leg >|', afterBtn > (await st()).t, `${afterBtn.toFixed(3)} -> ${(await st()).t.toFixed(3)}`);
await page.click('#fwd5'); await waitSeek(); const a = (await st()).t;
await page.click('#back5'); await waitSeek();
check('botões +5 s / -5 s', Math.abs(a - (await st()).t - 5) < 0.05);
await page.click('#fwdF'); await waitSeek(); const f1 = (await st()).t;
await page.click('#backF'); await waitSeek();
check('botões +1 f / -1 f', Math.abs(f1 - (await st()).t - 1 / fps) < 0.012);

// --- play/pause e velocidade ---
await page.keyboard.press('Space'); await page.waitForTimeout(400);
check('Espaço toca', !(await st()).paused);
await page.keyboard.press('k'); await page.waitForTimeout(200);
check('K pausa', (await st()).paused);
await page.keyboard.press('Space'); await page.waitForTimeout(200);
await page.keyboard.press('Space'); await page.waitForTimeout(200);
check('Espaço pausa de novo', (await st()).paused);
await page.selectOption('#speed', '0.5');
check('velocidade 0,5', (await st()).speed === 0.5);
await page.selectOption('#speed', '2');
check('velocidade 2', (await st()).speed === 2);
await page.selectOption('#speed', '1');

// --- barra clicável/arrastável ---
const box = (await page.locator('#track').boundingBox())!;
await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2); await waitSeek();
const dur = await page.evaluate(() => (document.querySelector('video') as HTMLVideoElement).duration);
check('clique na barra', Math.abs((await st()).t - dur / 2) < dur * 0.02, `t=${(await st()).t.toFixed(2)} de ${dur.toFixed(2)}`);
await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 8 }); await page.mouse.up(); await waitSeek();
check('arrastar na barra', Math.abs((await st()).t - dur * 0.75) < dur * 0.02, `t=${(await st()).t.toFixed(2)}`);
// marcas: o canvas tem pixels pintados
const painted = await page.evaluate(() => {
  const c = document.getElementById('marks') as HTMLCanvasElement;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
  return n;
});
check('marcas das legendas desenhadas', painted > 200, `${painted} px`);

// --- repetir a legenda ---
await page.click('#time'); await page.keyboard.type('0:30.00'); await page.keyboard.press('Enter'); await waitSeek();
await page.keyboard.press('r');
s = await st();
check('R liga o loop com a linha sob o cursor', s.loopOn && !!s.loopRange, JSON.stringify(s.loopRange));
const range = s.loopRange as { start: number; end: number };
await page.evaluate(([start, end]) => { const v = document.querySelector('video') as HTMLVideoElement; v.pause(); v.currentTime = end - 0.4; void v.play(); }, [range.start, range.end]);
await page.waitForTimeout(1500);
s = await st();
check('o loop volta ao início da linha', s.t >= range.start - 0.05 && s.t < range.end + 0.1, `t=${s.t.toFixed(2)} em [${range.start}, ${range.end}]`);
await page.keyboard.press('r');
check('R desliga o loop', !(await st()).loopOn);
await page.keyboard.press('k');

// --- visões: teclas 1-7 e screenshot de cada uma na cena 8 (30 s) ---
await page.click('#time'); await page.keyboard.type('0:30.00'); await page.keyboard.press('Enter'); await waitSeek();
await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
const names = ['desktop', 'theater', 'fullscreen', 'mweb-portrait', 'mweb-landscape', 'app-android', 'app-ios'];
for (let i = 0; i < names.length; i++) {
  await page.keyboard.press(String(i + 1));
  await page.waitForTimeout(900);
  const view = (await st()).view;
  check(`tecla ${i + 1} -> ${names[i]}`, view === names[i], view);
  const wins = await page.locator('.caption-window').count();
  check(`  ${names[i]}: legenda renderizada`, wins >= 1, `${wins} janelas`);
  await page.screenshot({ path: path.join(SHOTS, `${names[i]}.png`) });
}
// aviso de YTT pesado só nas visões de app
const foot = await page.locator('#foot').textContent();
console.log('rodapé:', foot);
// cena 20 em cada visão de app (muitas linhas) e a cena 11 (karaokê nativo) para ver os apps
for (const v of ['app-android', 'app-ios', 'mweb-portrait']) {
  await page.evaluate((v) => (window as any).__tensho.setView(v), v);
  for (const [name, t] of [['cena11', 42], ['cena08', 30]] as const) {
    await page.evaluate((t) => { (document.querySelector('video') as HTMLVideoElement).currentTime = t; }, t);
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(SHOTS, `${v}_${name}.png`) });
  }
}

check('sem erros no console', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} verificações OK; screenshots em ${SHOTS}`);
process.exit(bad.length ? 1 : 0);
