// Relógio do host: no painel nativo do Aegisub o tempo vem de fora (o Aegisub é a fonte da verdade).
// O <video> só toca sozinho entre as mensagens de tempo e é corrigido quando se afasta mais de ~1 frame.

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

export interface SyncAction {
  /** Novo `currentTime` do vídeo, ou null para deixá-lo como está. */
  seek: number | null;
  /** 'play' / 'pause' para mudar o estado do vídeo, ou null. */
  transport: 'play' | 'pause' | null;
}

/**
 * Decide o que fazer com o <video> ao chegar uma mensagem de tempo do host.
 * - Tocando: o vídeo toca sozinho; só corrige se a diferença passar de 1 frame (com folga de ruído).
 * - Parado: pausa e vai ao tempo exato (uma tolerância de ~0,2 ms evita refazer o seek igual).
 */
export function syncVideo(host: HostTime, video: VideoState, fps: number): SyncAction {
  if (!video.hasVideo) return { seek: null, transport: null };
  const frame = 1 / (fps > 0 ? fps : 30);
  const diff = Math.abs(video.currentTime - host.t);
  // Vídeo pesado: com um seek em curso ou esperando dados, um novo seek a cada mensagem do host (uma por frame)
  // reinicia a decodificação sem parar e o quadro nunca chega (o vídeo "congela" enquanto o tempo anda).
  // Espera o seek/buffer terminar; só um salto grande (o usuário foi para outro ponto) interrompe.
  const busy = !!(video.seeking || video.stalled);
  if (host.playing && busy) {
    return { seek: diff > RESEEK_WHILE_BUSY ? host.t : null, transport: null };
  }
  if (host.playing) {
    return {
      seek: diff > frame ? host.t : null,
      transport: video.paused ? 'play' : null,
    };
  }
  return {
    seek: diff > 0.0002 ? host.t : null,
    transport: video.paused ? null : 'pause',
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
