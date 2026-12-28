// Página do companion: vídeo por baixo, legendas do renderer por cima, escalado para a janela.
// Conversa com o host .NET (WebView2) por postMessage; aberta direto no navegador, usa <input type=file>.
import '../src/fonts/fonts.css';
import '../src/style/captions.css';
import { parseYtt } from '../src/srv3/parse';
import { activeEvents, renderAt, type DisplaySettings } from '../src/layout/render';
import { VIEW_SIZE, isApproximate, isMobileView, type ViewName } from '../src/layout/views';
import { effectReport } from '../src/layout/platform';
import { themeVars } from '../src/layout/theme';
import {
  DEFAULT_FPS, SPEEDS, clampTime, currentLine, fmtClock, markers, nextSubtitleStart, parseTimeInput, prevSubtitleStart,
} from '../src/time/nav';
import { RateLimiter, syncVideo } from '../src/time/hostclock';
import { CaptionClock, isStalled, type MediaSnapshot } from '../src/time/captionclock';
import type { YttDocument } from '../src/srv3/types';

/** Presets das capturas user-a/b/c. */
const VIEWER_PRESETS: Record<string, DisplaySettings | null> = {
  off: null,
  a: { fontFamily: 3, fontSizeIncrement: 1, background: '#000', backgroundOpacity: 1 },
  b: { color: '#ff0', backgroundOpacity: 0, charEdgeStyle: 3 },
  c: { fontSizeIncrement: -2, windowColor: '#fff', windowOpacity: 0.5 },
};

/** Moldura do aparelho: borda do CSS (`#device.phone`) e tamanho da tela em retrato (o player fica no topo). */
const PHONE_BORDER = 14;
const PORTRAIT_SCREEN = { width: 412, height: 915 };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const stage = $('stage');
const device = $<HTMLDivElement>('device');
const frame = $<HTMLDivElement>('frame');
const player = $<HTMLDivElement>('player');
const pageArea = $<HTMLDivElement>('page');
const viewerSel = $<HTMLSelectElement>('viewer');
const controlsChk = $<HTMLInputElement>('controls');
const playBtn = $<HTMLButtonElement>('play');
const timeIn = $<HTMLInputElement>('time');
const frameNoEl = $('frameNo');
const durEl = $('dur');
const speedSel = $<HTMLSelectElement>('speed');
const loopBtn = $<HTMLButtonElement>('loop');
const track = $('track');
const marksCanvas = $<HTMLCanvasElement>('marks');
const playedEl = $('played');
const cursorEl = $('cursor');
const loopBand = $('loopband');
const convEl = $('conv');
const foot = $('foot');

const host: { postMessage(m: unknown): void; addEventListener(t: string, f: (e: { data: any }) => void): void } | undefined =
  (window as any).chrome?.webview;

let doc: YttDocument | null = null;
let docRev = 0;
let view: ViewName = 'desktop';
let fps = DEFAULT_FPS;
let lastKey = '';
let fontsReady: Promise<unknown> | null = null;
let warnings: string[] = [];
let statusText = '';
let errorText = '';
let restoreTime: number | null = null;
let loopOn = false;
let loopRange: { start: number; end: number } | null = null;
let marksKey = '';
let lastWrap = 0;

function send(m: unknown): void { host?.postMessage(m); }

// ---- modo painel (Aegisub nativo): o tempo vem do host, os controles mandam comandos para ele ----
let hostClock = false;      // true no painel do Aegisub; false no companion e no navegador
let hostT = 0;              // último tempo recebido do host (usado quando não há vídeo)
let hostPlaying = false;
let diagOn = false;         // o host quer eco de diagnóstico (testes)
let embedded = false;       // dentro do VideoBox do Aegisub: sem barras, só o palco e a barrinha de visões
/** Visões oferecidas na interface. As do m.youtube.com (mweb-*) continuam no código, mas saíram da barra:
 *  no celular o que importa são os apps Android e iOS. */
const SHOWN_VIEWS: ViewName[] = ['desktop', 'theater', 'fullscreen', 'app-android', 'app-ios'];
const SHORT_LABEL: Record<string, string> = {
  desktop: 'PC', theater: 'Cinema', fullscreen: 'Cheia', 'mweb-portrait': 'Cel. \u2195',
  'mweb-landscape': 'Cel. \u2194', 'app-android': 'Android', 'app-ios': 'iOS',
};

/** Liga ou desliga o modo embutido: a barrinha de visões usa rótulos curtos (o texto completo vai para a dica). */
function setEmbedded(on: boolean): void {
  embedded = on;
  document.body.classList.toggle('embedded', on);
  document.querySelectorAll<HTMLButtonElement>('#views button').forEach((b) => {
    if (b.dataset.full === undefined) b.dataset.full = b.innerHTML;
    if (on) { b.textContent = SHORT_LABEL[b.dataset.view ?? ''] ?? b.textContent; b.dataset.tip ??= b.title; }
    else b.innerHTML = b.dataset.full;
  });
  fit();
}

/** Devolve o foco do teclado ao Aegisub (a página nunca fica com ele no modo embutido). */
function focusBack(): void { if (embedded) send({ type: 'focusBack' }); }
const seekLimiter = new RateLimiter(1000 / 60);
let pendingSeek: number | null = null;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;

/** Há vídeo carregado e com metadados (senão o tempo é o do host, com fundo preto). */
const hasVideo = (): boolean => !!video.currentSrc && video.readyState >= 1 && !video.error;
// O vídeo travou (buffer vazio): `waiting` liga, `playing`/`canplay`/`seeked`/`loadstart` desligam.
let videoWaiting = false;
/** Velocidade escolhida; o playbackRate pode sair dela por instantes para alcançar o host. */
let speed = 1;
const captionClock = new CaptionClock();
const mediaSnapshot = (): MediaSnapshot => ({
  currentTime: video.currentTime, seeking: video.seeking, readyState: video.readyState,
  paused: video.paused, ended: video.ended, waiting: videoWaiting,
});
/** Tempo atual: o do quadro que o vídeo mostra (congela com o vídeo travado); sem vídeo, o do host. */
const curTime = (): number => (hostClock && !hasVideo() ? hostT : captionClock.read(mediaSnapshot()));

/** Pede ao host (Aegisub) para ir a `t`; no máximo ~60 mensagens/s, a última sempre sai. */
function hostSeek(t: number): void {
  pendingSeek = t;
  if (seekLimiter.take(performance.now())) { flushSeek(); return; }
  if (pendingTimer === null) pendingTimer = setTimeout(flushSeek, 1000 / 60);
}
function flushSeek(): void {
  if (pendingTimer !== null) { clearTimeout(pendingTimer); pendingTimer = null; }
  if (pendingSeek === null) return;
  send({ type: 'cmd', action: 'seek', t: pendingSeek });
  pendingSeek = null;
}

/** Aplica ao <video> o tempo que o Aegisub mandou. */
function applyHostTime(): void {
  const snap = mediaSnapshot();
  const a = syncVideo({ t: hostT, playing: hostPlaying },
    { currentTime: video.currentTime, paused: video.paused, hasVideo: hasVideo(), seeking: snap.seeking, stalled: isStalled(snap) && !snap.seeking }, fps, speed);
  if (video.playbackRate !== speed * a.nudge) video.playbackRate = speed * a.nudge;
  if (a.seek !== null) { restoreTime = null; video.currentTime = a.seek; }
  if (a.transport === 'play') void video.play().catch(() => {});
  else if (a.transport === 'pause') video.pause();
}

// ---- rodapé ----
function appWarning(): string {
  if (!doc || !isApproximate(view)) return '';
  const r = effectReport(doc, fps);
  return r.heavy ? `este YTT pode não aparecer nos apps (${r.reasons.join('; ')})` : '';
}

function updateFooter(): void {
  const parts = [errorText, statusText, ...warnings].filter(Boolean);
  foot.textContent = parts.join('  ·  ');
  const app = appWarning();
  if (app) {
    const s = document.createElement('span');
    s.className = 'warn';
    s.textContent = (foot.textContent ? '  ·  ' : '') + app;
    foot.appendChild(s);
  }
  foot.classList.toggle('err', !!errorText);
  foot.title = foot.textContent ?? '';
}

function loadFonts(): Promise<unknown> {
  if (!fontsReady) {
    const faces = ['16px Roboto', 'bold 16px Roboto', '500 16px Roboto', 'italic 16px Roboto', 'italic bold 16px Roboto', '16px "Carrois Gothic SC"', '16px Montserrat'];
    fontsReady = Promise.all(faces.map((f) => document.fonts.load(f, 'AaÁçã'))).then(() => document.fonts.ready);
  }
  return fontsReady;
}

function persistSettings(): void {
  send({ type: 'settings', view, viewer: viewerSel.value, controls: controlsChk.checked, speed, loop: loopOn });
}

// ---- layout: player no tamanho real da visão, escalado para a janela ----
function fit(): void {
  const { width, height } = VIEW_SIZE[view];
  const mobile = isMobileView(view);
  const portrait = view === 'mweb-portrait';
  const screenW = portrait ? PORTRAIT_SCREEN.width : width;
  const screenH = portrait ? PORTRAIT_SCREEN.height : height;
  device.classList.toggle('phone', mobile);
  device.classList.toggle('portrait', portrait);
  device.classList.toggle('approx', isApproximate(view));
  device.style.width = `${screenW}px`;
  device.style.height = `${screenH}px`;
  frame.style.width = `${width}px`;
  frame.style.height = `${height}px`;
  pageArea.style.top = `${height}px`;
  const border = mobile ? PHONE_BORDER : 0;
  const totalW = screenW + 2 * border;
  const totalH = screenH + 2 * border;
  const pad = mobile ? 12 : 0;
  const s = Math.min((stage.clientWidth - pad) / totalW, (stage.clientHeight - pad) / totalH);
  // left/top 50% + transform-origin 0 0 (canto da caixa com borda): o centro do aparelho vai para o centro do palco
  device.style.transform = `scale(${s}) translate(${-totalW / 2}px, ${-totalH / 2}px)`;
}

function setView(v: ViewName, save = true): void {
  view = v;
  document.querySelectorAll<HTMLButtonElement>('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  lastKey = '';
  fit();
  updateFooter();
  if (save) persistSettings();
}

// ---- tempo ----
function docEnd(): number {
  if (!doc || !doc.events.length) return 0;
  return Math.max(...doc.events.map((e) => (e.t + e.d) / 1000));
}

const duration = (): number => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : docEnd());

function seekTo(t: number): void {
  restoreTime = null;
  const c = clampTime(t, duration(), fps);
  if (hostClock) { hostSeek(c); return; }
  video.currentTime = c;
}

/** Vai para a grade de frames (n / fps) e soma meio milissegundo para o seek cair dentro do frame. */
function snapFrame(t: number, dir: number): number {
  const n = Math.round(t * fps + dir);
  return Math.max(0, n / fps + 0.0005);
}

function stepFrame(dir: number): void {
  if (hostClock) { send({ type: 'cmd', action: 'step', dir }); return; }
  video.pause();
  seekTo(snapFrame(video.currentTime, dir));
}

function stepSeconds(sec: number): void { seekTo(curTime() + sec); }

function pauseVideo(): void {
  if (hostClock) send({ type: 'cmd', action: 'pause' }); else video.pause();
}

function jumpSubtitle(dir: 1 | -1): void {
  if (!doc) return;
  const now = curTime();
  const t = dir > 0 ? nextSubtitleStart(doc, now, fps) : prevSubtitleStart(doc, now, fps);
  if (t !== null) seekTo(t + 0.0005);
}

function togglePlay(): void {
  if (hostClock) { send({ type: 'cmd', action: 'toggle' }); return; }
  if (video.paused) void video.play().catch(() => {}); else video.pause();
}

function setLoop(on: boolean, save = true): void {
  if (hostClock) on = false;   // sem equivalente no Aegisub
  loopOn = on;
  loopRange = on && doc ? currentLine(doc, curTime(), fps) : null;
  loopBtn.classList.toggle('on', on);
  if (save) persistSettings();
}

function setSpeed(v: number, save = true): void {
  const sp = (SPEEDS as readonly number[]).includes(v) ? v : 1;
  video.defaultPlaybackRate = sp;   // trocar de arquivo volta o playbackRate a este
  speed = sp;
  video.playbackRate = sp;
  speedSel.value = String(sp);
  if (save) persistSettings();
}

/** Mantém o loop: ao fim da linha volta ao início; se o usuário saiu dela, adota a linha onde caiu. */
function runLoop(t: number): void {
  if (hostClock || !loopOn || !doc) return;
  if (loopRange && t >= loopRange.start - 0.02 && t < loopRange.end) return;
  const natural = !!loopRange && t >= loopRange.end && t < loopRange.end + 0.5;
  const now = performance.now();
  if (loopRange && natural) {
    if (now - lastWrap > 80) { lastWrap = now; video.currentTime = loopRange.start + 0.0005; }
    return;
  }
  loopRange = currentLine(doc, t, fps);
}

// ---- barra de progresso ----
function drawMarks(): void {
  const w = Math.max(1, Math.round(track.clientWidth));
  const h = Math.max(1, Math.round(track.clientHeight));
  const dur = duration();
  const key = `${w}x${h}|${dur}|${fps}|${docRev}`;
  if (key === marksKey) return;
  marksKey = key;
  marksCanvas.width = w;
  marksCanvas.height = h;
  const g = marksCanvas.getContext('2d')!;
  g.clearRect(0, 0, w, h);
  if (!doc || dur <= 0) return;
  for (const m of markers(doc, fps)) {
    const x = (m.startMs / 1000 / dur) * w;
    const wd = Math.max(1.5, ((m.endMs - m.startMs) / 1000 / dur) * w);
    g.fillStyle = m.count > 1 ? '#8bc34a' : '#5b9bd5';
    g.fillRect(x, 4, wd, h - 8);
  }
}

function updateTimeUi(t: number): void {
  const dur = duration();
  const pctPlayed = dur > 0 ? Math.min(100, (t / dur) * 100) : 0;
  playedEl.style.width = `${pctPlayed}%`;
  cursorEl.style.left = `${pctPlayed}%`;
  if (loopOn && loopRange && dur > 0) {
    loopBand.style.display = 'block';
    loopBand.style.left = `${(loopRange.start / dur) * 100}%`;
    loopBand.style.width = `${((loopRange.end - loopRange.start) / dur) * 100}%`;
  } else loopBand.style.display = 'none';
  if (document.activeElement !== timeIn) timeIn.value = fmtClock(t);
  frameNoEl.textContent = `f${Math.round(t * fps)}`;
  durEl.textContent = fmtClock(dur);
}

function trackSeek(clientX: number): void {
  const r = track.getBoundingClientRect();
  const dur = duration();
  if (dur <= 0 || r.width <= 0) return;
  seekTo(((clientX - r.left) / r.width) * dur);
}

track.addEventListener('pointerdown', (e) => {
  track.setPointerCapture(e.pointerId);
  trackSeek(e.clientX);
  const move = (ev: PointerEvent): void => trackSeek(ev.clientX);
  const up = (): void => {
    track.removeEventListener('pointermove', move);
    track.removeEventListener('pointerup', up);
    track.removeEventListener('pointercancel', up);
  };
  track.addEventListener('pointermove', move);
  track.addEventListener('pointerup', up);
  track.addEventListener('pointercancel', up);
});

timeIn.addEventListener('focus', () => timeIn.select());
timeIn.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    const t = parseTimeInput(timeIn.value, fps);
    timeIn.classList.toggle('bad', t === null);
    if (t !== null) { seekTo(t); timeIn.blur(); }
  } else if (e.key === 'Escape') { timeIn.classList.remove('bad'); timeIn.blur(); }
});
timeIn.addEventListener('blur', () => timeIn.classList.remove('bad'));

// ---- doc / vídeo ----
function setYtt(text: string): void {
  try {
    doc = parseYtt(text);
    errorText = '';
    docRev++;
    if (diagOn) send({ type: 'diag', what: 'ytt', rev: docRev, events: doc.events.length });
  } catch (e) {
    errorText = `YTT inválido: ${(e as Error).message}`;
  }
  lastKey = '';
  if (loopOn) setLoop(true, false);
  updateFooter();
}

/** `color`: vídeo fictício do Aegisub. Não há arquivo, mas as legendas aparecem sobre a cor dele. */
/** `check`: segunda cor e tamanho do vídeo fictício xadrez (casas de 8 px do vídeo, na escala em que ele aparece). */
function setVideo(url: string, color = '', check?: { color2: string; w: number; h: number }): void {
  document.body.classList.toggle('novideo', !url && !color);
  document.body.classList.toggle('solid', !url && !!color);
  document.body.style.setProperty('--solid', color || '#000');
  const on = !url && check && check.w > 0 && check.h > 0;
  document.body.style.setProperty('--check', on ? `repeating-conic-gradient(${check.color2} 0 25%, ${color} 0 50%)` : 'none');
  document.body.style.setProperty('--check-size', on ? `${1600 / check.w}% ${1600 / check.h}%` : 'auto');
  if (!url) {
    // vídeo fechado no host: volta ao fundo preto
    if (video.getAttribute('src')) { video.removeAttribute('src'); video.load(); }
    return;
  }
  const t = hostClock ? hostT : video.currentTime;
  video.src = url;
  // mantém a posição ao trocar o arquivo (ex.: proxy); um `seek` do host que chegue depois cancela isso
  restoreTime = t;
  video.addEventListener('loadedmetadata', () => {
    if (restoreTime !== null && restoreTime > 0 && restoreTime < video.duration) video.currentTime = restoreTime;
    restoreTime = null;
    if (hostClock) applyHostTime();
  }, { once: true });
}

function tick(): void {
  const t = curTime();
  playBtn.textContent = (hostClock ? !hostPlaying : video.paused) ? 'Play' : 'Pause';
  runLoop(t);
  drawMarks();
  updateTimeUi(t);
  if (doc) {
    const d = doc;
    // só remonta o DOM quando o conjunto de eventos ativos (ou as opções) muda
    const ids = activeEvents(d, t).map((e) => d.events.indexOf(e)).join(',');
    const key = `${view}|${controlsChk.checked}|${viewerSel.value}|${ids}|${docRev}`;
    if (key !== lastKey) {
      lastKey = key;
      const { width, height } = VIEW_SIZE[view];
      loadFonts().then(() => {
        if (lastKey !== key) return;
        renderAt(d, t, player, {
          width, height, view, controlsVisible: controlsChk.checked, displaySettings: VIEWER_PRESETS[viewerSel.value],
        });
        if (diagOn) send({ type: 'diag', what: 'render', t, text: (player.textContent ?? '').slice(0, 120) });
      });
    }
  }
  requestAnimationFrame(tick);
}

// ---- aviso de atualização (o texto e os botões vêm prontos do host) ----
const updBar = $('updbar');
const updNotes = $('updnotes');
const updNews = $<HTMLButtonElement>('updnews');
const updApply = $<HTMLButtonElement>('updapply');
const updLater = $<HTMLButtonElement>('updlater');

function showUpdate(m: any): void {
  const visible = !!m.visible;
  updBar.classList.toggle('show', visible);
  updBar.classList.toggle('err', !!m.error);
  $('updtext').textContent = String(m.text ?? '');
  const notes = String(m.notes ?? '');
  updNotes.textContent = notes;
  if (!notes) updNotes.style.display = 'none';
  updNews.style.display = visible && notes ? '' : 'none';
  updApply.style.display = visible && m.canApply ? '' : 'none';
  updApply.disabled = !!m.busy;
  updLater.style.display = visible && !m.busy ? '' : 'none';
  updLater.textContent = String(m.laterLabel ?? 'Depois');
  fit();
}
updNews.addEventListener('click', () => { updNotes.style.display = updNotes.style.display === 'none' ? 'block' : 'none'; fit(); });
updApply.addEventListener('click', () => send({ type: 'updateAction', action: 'apply' }));
updLater.addEventListener('click', () => send({ type: 'updateAction', action: 'later' }));

// ---- mensagens do host ----
function onHostMessage(m: any): void {
  switch (m?.type) {
    case 'ytt':
      setYtt(String(m.text ?? ''));
      warnings = Array.isArray(m.warnings) ? m.warnings.map(String) : [];
      if (typeof m.ms === 'number') convEl.textContent = `conversão: ${Math.round(m.ms)} ms`;
      updateFooter();
      break;
    case 'video': setVideo(String(m.url ?? ''), String(m.color ?? ''), m.color2 ? { color2: String(m.color2), w: Number(m.w), h: Number(m.h) } : undefined); break;
    case 'speed': setSpeed(Number(m.speed) || 1, false); break;   // a velocidade é a do Aegisub
    case 'seek': restoreTime = null; video.currentTime = Number(m.t) || 0; break;
    case 'mode':
      // painel nativo: tempo e velocidade do host, sem repetir
      if (typeof m.host === 'boolean') {
        hostClock = m.host;
        video.muted = hostClock;   // o som é do Aegisub
        document.body.classList.toggle('hosted', hostClock);
        loopBtn.disabled = hostClock;
        if (hostClock) { loopOn = false; loopRange = null; loopBtn.classList.remove('on'); }
      }
      if (typeof m.diag === 'boolean') diagOn = m.diag;
      if (typeof m.emptyText === 'string') $('novideo').textContent = m.emptyText;
      if (typeof m.embedded === 'boolean') setEmbedded(m.embedded);
      break;
    case 'theme': {
      const t = themeVars(m.ui);
      for (const [k, v] of Object.entries(t.vars)) document.documentElement.style.setProperty(k, v);
      document.documentElement.style.colorScheme = t.dark ? 'dark' : 'light';
      lastKey = '';
      break;
    }
    case 'time':
      hostT = Number(m.t) || 0;
      hostPlaying = !!m.playing;
      if (hostClock) {
        restoreTime = null;
        applyHostTime();
        if (diagOn) send({ type: 'diag', what: 'time', host: hostT, shown: curTime(), playing: hostPlaying, muted: video.muted });
      }
      break;
    case 'fps': if (Number(m.fps) > 0) { fps = Number(m.fps); marksKey = ''; } break;
    case 'status': statusText = String(m.text ?? ''); updateFooter(); break;
    case 'error': errorText = String(m.text ?? ''); updateFooter(); break;
    case 'update': showUpdate(m); break;
    case 'settings':
      if (hostClock) { m = { ...m, speed: undefined, loop: undefined }; }
      if (m.viewer && m.viewer in VIEWER_PRESETS) viewerSel.value = m.viewer;
      if (typeof m.controls === 'boolean') controlsChk.checked = m.controls;
      if (typeof m.speed === 'number') setSpeed(m.speed, false);
      if (typeof m.loop === 'boolean') setLoop(m.loop, false);
      if (m.view && (SHOWN_VIEWS as string[]).includes(m.view)) setView(m.view, false);
      lastKey = '';
      break;
  }
}
host?.addEventListener('message', (e) => onHostMessage(e.data));

// ---- interface ----
document.querySelectorAll<HTMLButtonElement>('#views button').forEach((b) =>
  b.addEventListener('click', () => { setView(b.dataset.view as ViewName); b.blur(); }));
viewerSel.addEventListener('change', () => { lastKey = ''; persistSettings(); });
controlsChk.addEventListener('change', () => { lastKey = ''; persistSettings(); });
speedSel.addEventListener('change', () => {
  if (hostClock) send({ type: 'cmd', action: 'speed', t: Number(speedSel.value) });   // o Aegisub muda e avisa de volta
  else setSpeed(Number(speedSel.value));
  speedSel.blur();
});
loopBtn.addEventListener('click', () => { setLoop(!loopOn); loopBtn.blur(); });

/** Botão da barra: faz a ação e tira o foco (senão a barra de espaço clicaria de novo no botão). */
function bind(id: string, fn: () => void): void {
  const b = $<HTMLButtonElement>(id);
  b.addEventListener('click', () => { fn(); b.blur(); });
}
bind('play', togglePlay);
bind('prevSub', () => jumpSubtitle(-1));
bind('nextSub', () => jumpSubtitle(1));
bind('back5', () => stepSeconds(-5));
bind('fwd5', () => stepSeconds(5));
bind('backF', () => stepFrame(-1));
bind('fwdF', () => stepFrame(1));
video.addEventListener('click', togglePlay);
video.addEventListener('waiting', () => { videoWaiting = true; });
for (const ev of ['playing', 'canplay', 'seeked', 'pause', 'ended']) video.addEventListener(ev, () => { videoWaiting = false; });
for (const ev of ['loadstart', 'emptied']) video.addEventListener(ev, () => { videoWaiting = false; captionClock.reset(); });
video.addEventListener('error', () => {
  if (!video.currentSrc) return;
  const code = video.error?.code ?? 0;
  send({ type: 'videoError', code, message: video.error?.message ?? '' });
  if (!host) { errorText = 'O navegador não consegue tocar este vídeo.'; updateFooter(); }
});
video.addEventListener('loadedmetadata', () => { marksKey = ''; });
video.addEventListener('durationchange', () => { marksKey = ''; });
window.addEventListener('resize', () => { fit(); marksKey = ''; });
window.addEventListener('pointerup', () => focusBack());

window.addEventListener('keydown', (e) => {
  const el = e.target as HTMLElement;
  const tag = el.tagName;
  // não rouba teclas de campos de texto e listas
  if (tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (tag === 'INPUT' && ['text', 'file', 'number'].includes((el as HTMLInputElement).type)) return;
  if (e.altKey || e.metaKey) return;
  const k = e.key;
  const lower = k.length === 1 ? k.toLowerCase() : k;
  let handled = true;
  if (k === ' ') togglePlay();
  else if (k === 'ArrowLeft') { if (e.ctrlKey) jumpSubtitle(-1); else if (e.shiftKey) stepSeconds(-5); else stepFrame(-1); }
  else if (k === 'ArrowRight') { if (e.ctrlKey) jumpSubtitle(1); else if (e.shiftKey) stepSeconds(5); else stepFrame(1); }
  else if (e.ctrlKey) handled = false;
  else if (lower === 'j') stepSeconds(-5);
  else if (lower === 'k') pauseVideo();
  else if (lower === 'l') stepSeconds(5);
  else if (k === ',') stepFrame(-1);
  else if (k === '.') stepFrame(1);
  else if (lower === 'r') setLoop(!loopOn);
  else if (/^[1-5]$/.test(k)) setView(SHOWN_VIEWS[Number(k) - 1]);
  else handled = false;
  if (handled) e.preventDefault();
});

// ---- modo avulso (sem host): arquivos locais ----
if (!host) {
  document.body.classList.add('standalone');
  $<HTMLInputElement>('file-video').addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) { video.src = URL.createObjectURL(f); }
  });
  $<HTMLInputElement>('file-ytt').addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) setYtt(await f.text());
  });
}

// ganchos para teste automatizado no navegador (o host não os usa)
(window as any).__tensho = {
  setView, setLoop, setSpeed, loadVideo: (url: string) => { video.src = url; }, loadYtt: setYtt,
  get state() { return { view, loopOn, loopRange, fps, t: video.currentTime, speed, paused: video.paused, hostClock, hostT, hostPlaying }; },
};

document.body.classList.add('novideo');   // até o host mandar um vídeo (só aparece no modo embutido)
setView('desktop', false);
requestAnimationFrame(tick);
send({ type: 'ready' });
