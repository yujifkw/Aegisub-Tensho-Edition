/**
 * Print do modo "App Android" do preview (etapa 2.14): carrega o vídeo de calibração e um YTT com a legenda
 * padrão (sem pen), escolhe a visão Android e salva o recorte em PNG.
 * Uso: npm run build:app && npx vite preview --config vite.app.config.ts --port 4178 --strictPort &
 *      APP_URL=http://127.0.0.1:4178/ SHOT=caminho.png npx tsx test/e2e/android-look.ts
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { OUT } from '../fidelity/common';

const URL_ = process.env.APP_URL ?? 'http://127.0.0.1:4178/';
const SHOT = process.env.SHOT ?? path.join(OUT, 'android-look.png');
const TEXT = process.env.TEXT ?? 'From the minute I';
const MULTI = process.env.MULTI === '1'; // 2.15: linha com 3 cores (karaokê), para conferir a caixa única
const head = MULTI ? '<pen id="1" fc="#FF4040" fo="254" b="1"/><pen id="2" fc="#FEFEFE" fo="254" b="1"/><pen id="3" fc="#FFE0A0" fo="254" b="1"/>' : '';
const body = MULTI ? '<s p="1">Take</s><s p="2"> my </s><s p="3">soul</s>' : TEXT;
const ytt = `<?xml version="1.0" encoding="utf-8"?><timedtext format="3"><head><wp id="0" ap="7" ah="50" av="100"/><ws id="0" ju="2"/>${head}</head><body><p t="1000" d="600000" wp="0" ws="0">${body}</p></body></timedtext>`;
const yttFile = path.join(os.tmpdir(), 'tensho-android-look.ytt');
fs.writeFileSync(yttFile, ytt, 'utf8');

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 940 } });
await page.goto(URL_);
await page.setInputFiles('#file-video', path.join(OUT, 'calibracao.mp4'));
await page.setInputFiles('#file-ytt', yttFile);
await page.waitForFunction(() => { const v = document.querySelector('video') as HTMLVideoElement; return v.readyState >= 2 && v.duration > 10; });
await page.evaluate(() => { const v = document.querySelector('video') as HTMLVideoElement; v.muted = true; v.currentTime = 2; v.pause(); });
await page.click('[data-view="app-android"]');
await page.waitForTimeout(800);
const el = await page.$('#player');
if (!el) throw new Error('#player não encontrado');
await el.screenshot({ path: SHOT });
await browser.close();
console.log('salvo em', SHOT);
