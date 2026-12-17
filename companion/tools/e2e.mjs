// Teste de ponta a ponta sem Aegisub: abre o companion, simula o Lua (simulate.ps1) e confere a página por CDP.
// Uso (da pasta renderer/, onde está o playwright-core): node ../companion/tools/e2e.mjs [caminho do TenshoPreview.exe]
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const require = createRequire(path.join(repo, 'renderer', 'package.json'));
const { chromium } = require('playwright-core');

const exe = process.argv[2] ?? path.join(repo, 'companion', 'bin', 'Release', 'net10.0-windows', 'TenshoPreview.exe');
const port = 9333;
const sim = (...args) => {
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, 'simulate.ps1'), ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`simulate.ps1 falhou: ${r.stderr}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(exe, [], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
  stdio: 'ignore',
});
console.log('companion PID', child.pid);
let failed = false;
const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FALHA'} ${msg}`); if (!ok) failed = true; };

try {
  await sleep(2500);
  sim('-Cmd', 'open', '-Ms', '1000', '-Fps', '29.97');

  let browser;
  for (let i = 0; i < 30 && !browser; i++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await sleep(500); }
  }
  if (!browser) throw new Error('não conectou por CDP');
  let page;
  for (let i = 0; i < 30 && !page; i++) {
    page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('app.tensho'));
    if (!page) await sleep(300);
  }
  if (!page) throw new Error('página app.tensho não encontrada');

  // 1) a página recebeu o YTT (tempo de conversão aparece na barra)
  await page.waitForFunction(() => /conversão: \d+ ms/.test(document.getElementById('conv')?.textContent ?? ''), null, { timeout: 15000 });
  check(true, 'página recebeu o YTT: ' + await page.textContent('#conv'));

  // 2) update + seek para 30 s
  sim('-Cmd', 'update');
  await sleep(1200);
  sim('-Cmd', 'seek', '-Ms', '30000');
  try {
    await page.waitForFunction(() => {
      const v = document.getElementById('video');
      return v.readyState >= 2 && Math.abs(v.currentTime - 30) < 0.2;
    }, null, { timeout: 15000 });
  } catch (e) {
    console.log('estado do vídeo:', await page.evaluate(() => {
      const v = document.getElementById('video');
      return { src: v.currentSrc, rs: v.readyState, t: v.currentTime, err: v.error && v.error.message, foot: document.getElementById('foot').textContent };
    }));
    throw e;
  }
  await page.waitForFunction(() => document.querySelectorAll('.caption-window').length > 0, null, { timeout: 10000 });
  await sleep(500);

  const info = await page.evaluate(() => ({
    n: document.querySelectorAll('.caption-window').length,
    texts: [...document.querySelectorAll('.caption-window')].map((w) => w.textContent),
    t: document.getElementById('video').currentTime,
    foot: document.getElementById('foot').textContent,
  }));
  console.log('t =', info.t, 'janelas =', info.n, JSON.stringify(info.texts));
  check(info.n === 5, `5 .caption-window em 30 s (achou ${info.n})`);
  check(info.texts.every((t) => t.trim().length > 0), 'todas com texto');
  check(!/falha|erro/i.test(info.foot), 'rodapé sem erro: ' + JSON.stringify(info.foot));

  const out = path.join(repo, 'reference-kit', 'out', 'companion-e2e.png');
  await page.screenshot({ path: out });
  console.log('screenshot:', out);
  await browser.close();
} catch (e) {
  console.error('ERRO', e);
  failed = true;
} finally {
  spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
}
process.exit(failed ? 1 : 0);
