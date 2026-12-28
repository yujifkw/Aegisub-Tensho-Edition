// Relógio do host: no painel nativo do Aegisub o tempo vem de fora (o Aegisub é a fonte da verdade).
// O <video> toca sozinho entre as mensagens de tempo; atraso pequeno é tirado acelerando ou freando de leve, salto vira seek.

export interface HostTime {
  /** Tempo do Aegisub, em segundos. */
  t: number;
  /** O Aegisub está tocando. */
  playing: boolean;
}

export interface VideoState {
  currentTime: number;
  paused: boolean;
  /** Já existe vídeo carregado e com metadados. */
  hasVideo: boolean;
  /** Um seek ainda não terminou (o `currentTime` já mostra o destino, mas o quadro não chegou). */
  seeking?: boolean;
  /** O vídeo está esperando dados (`waiting`/`stalled`, ou `readyState` abaixo de HAVE_FUTURE_DATA tocando). */
  stalled?: boolean;
}

/** Diferença (s) a partir da qual vale interromper um seek ou uma espera de dados para ir ao tempo do host. */
export const RESEEK_WHILE_BUSY = 2;

/** Tocando: diferença (s de vídeo, a 1x) a partir da qual vale um seek em vez de acertar pela velocidade. */
export const SEEK_WHILE_PLAYING = 0.25;
/** Quanto a velocidade pode sair do normal para alcançar o host (15 %: não se nota no vídeo, que é mudo). */
const MAX_NUDGE = 0.15;

export interface SyncAction {
  /** Novo `currentTime` do vídeo, ou null para deixá-lo como está. */
  seek: number | null;
  /** 'play' / 'pause' para mudar o estado do vídeo, ou null. */
  transport: 'play' | 'pause' | null;
  /** Fator sobre a velocidade escolhida (1 = normal): acima de 1 o vídeo está atrás do host e alcança. */
  nudge: number;
}

/**
 * Decide o que fazer com o <video> ao chegar uma mensagem de tempo do host.
 * - Tocando: o vídeo toca sozinho. Até meio frame, nada; até SEEK_WHILE_PLAYING, acerta pela velocidade (`nudge`); além
 *   disso, seek. Um seek a cada frame de atraso não converge: ele próprio atrasa o vídeo e pede outro (12 por segundo).
 * - Parado: pausa e vai ao tempo exato (uma tolerância de ~0,2 ms evita refazer o seek igual).
 */
export function syncVideo(host: HostTime, video: VideoState, fps: number, speed = 1): SyncAction {
  if (!video.hasVideo) return { seek: null, transport: null, nudge: 1 };
  const frame = 1 / (fps > 0 ? fps : 30);
  const behind = host.t - video.currentTime;
  const diff = Math.abs(behind);
  // Vídeo pesado: com um seek em curso ou esperando dados, um novo seek a cada mensagem do host (uma por frame)
  // reinicia a decodificação sem parar e o quadro nunca chega (o vídeo "congela" enquanto o tempo anda).
  // Espera o seek/buffer terminar; só um salto grande (o usuário foi para outro ponto) interrompe.
  const busy = !!(video.seeking || video.stalled);
  if (host.playing && busy) {
    return { seek: diff > RESEEK_WHILE_BUSY ? host.t : null, transport: null, nudge: 1 };
  }
  if (host.playing) {
    const seek = diff > SEEK_WHILE_PLAYING * Math.max(1, speed);
    const pull = Math.max(-MAX_NUDGE, Math.min(MAX_NUDGE, (behind * 1.5) / speed));
    return {
      seek: seek ? host.t : null,
      transport: video.paused ? 'play' : null,
      nudge: seek || diff <= frame / 2 ? 1 : 1 + Math.round(pull * 100) / 100,
    };
  }
  return {
    seek: diff > 0.0002 ? host.t : null,
    transport: video.paused ? null : 'pause',
    nudge: 1,
  };
}

/** Limita o envio ao host a no máximo `perSecond` mensagens por segundo (a última sempre vence). */
export class RateLimiter {
  private last = -Infinity;
  constructor(private readonly minGapMs: number) {}
  /** Verdadeiro se já pode enviar; marca o instante. */
  take(nowMs: number): boolean {
    if (nowMs - this.last < this.minGapMs) return false;
    this.last = nowMs;
    return true;
  }
}
