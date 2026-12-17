import '../src/fonts/fonts.css';
import '../src/style/captions.css';
import { parseYtt } from '../src/srv3/parse';
import { activeEvents, renderAt, type DisplaySettings, type ViewName } from '../src/layout/render';
import type { YttDocument } from '../src/srv3/types';
import { VIEW_SIZE } from '../src/layout/views';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const frame = $<HTMLDivElement>('frame');
const player = $<HTMLDivElement>('player');
const info = $('info');
const viewSel = $<HTMLSelectElement>('view');
const controlsChk = $<HTMLInputElement>('controls');
const settingsIn = $<HTMLInputElement>('settings');

let doc: YttDocument | null = null;
let lastKey = '';

function currentSettings(): DisplaySettings | null {
  const raw = settingsIn.value.trim();
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function applyView(): void {
  const { width, height } = VIEW_SIZE[viewSel.value as ViewName];
  frame.style.width = `${width}px`;
  frame.style.height = `${height}px`;
  lastKey = '';
}

function tick(): void {
  if (doc) {
    const t = video.currentTime;
    const view = viewSel.value as ViewName;
    // só remonta o DOM quando o conjunto de eventos ativos (ou as opções) muda
    const ids = activeEvents(doc, t).map((e) => doc!.events.indexOf(e)).join(',');
    const key = `${view}|${controlsChk.checked}|${settingsIn.value}|${ids}`;
    if (key !== lastKey) {
      lastKey = key;
      const { width, height } = VIEW_SIZE[view];
      renderAt(doc, t, player, {
        width, height, view, controlsVisible: controlsChk.checked, displaySettings: currentSettings(),
      });
    }
    info.textContent = `t = ${t.toFixed(3)} s · ${doc.events.length} eventos`;
  }
  requestAnimationFrame(tick);
}

$<HTMLInputElement>('file-video').addEventListener('change', (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (f) video.src = URL.createObjectURL(f);
});
$<HTMLInputElement>('file-ytt').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  doc = parseYtt(await f.text());
  lastKey = '';
});
viewSel.addEventListener('change', applyView);
for (const el of [controlsChk, settingsIn]) el.addEventListener('input', () => { lastKey = ''; });

applyView();
requestAnimationFrame(tick);
