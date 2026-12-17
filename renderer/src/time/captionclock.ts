// Relógio das legendas: segue o quadro que o vídeo realmente mostra, não um relógio próprio nem o `currentTime`
// cru. Durante um seek, `video.currentTime` já devolve o destino enquanto o quadro antigo continua na tela; e com
// o buffer vazio (`waiting`/`stalled`) o tempo não anda. Nos dois casos a legenda congela junto com a imagem e
// volta em sincronia quando o vídeo volta a tocar.

export interface MediaSnapshot {
  currentTime: number;
  seeking: boolean;
  /** HTMLMediaElement.readyState (3 = HAVE_FUTURE_DATA). */
  readyState: number;
  paused: boolean;
  ended?: boolean;
  /** `waiting` recebido e ainda sem `playing`/`canplay`/`seeked`. */
  waiting?: boolean;
}

/** O vídeo travou: seek em curso, ou tocando sem dados suficientes. */
export function isStalled(m: MediaSnapshot): boolean {
  if (m.seeking) return true;
  if (m.paused || m.ended) return false;
  // `waiting` só vale enquanto o buffer ainda não está cheio (um `playing` perdido não congela a legenda para sempre)
  return (!!m.waiting && m.readyState < 4) || m.readyState < 3;
}

export class CaptionClock {
  private shown = 0;
  private known = false;

  /** Tempo que as legendas devem usar agora. */
  read(m: MediaSnapshot): number {
    if (!this.known || !isStalled(m)) {
      this.shown = m.currentTime;
      this.known = true;
    }
    return this.shown;
  }

  /** Troca de arquivo ou vídeo fechado: o próximo `read` volta a seguir o vídeo. */
  reset(): void { this.known = false; }
}
