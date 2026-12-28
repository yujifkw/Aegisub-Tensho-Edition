import { describe, expect, it } from 'vitest';
import { RateLimiter, syncVideo } from '../../src/time/hostclock';

const FPS = 24;
const v = (currentTime: number, paused: boolean, hasVideo = true) => ({ currentTime, paused, hasVideo });

describe('syncVideo (relógio do host)', () => {
  it('sem vídeo não faz nada', () => {
    expect(syncVideo({ t: 5, playing: true }, v(0, true, false), FPS)).toEqual({ seek: null, transport: null, nudge: 1 });
  });
  it('tocando: não mexe se a diferença é menor que meio frame', () => {
    expect(syncVideo({ t: 10, playing: true }, v(10.015, false), FPS)).toEqual({ seek: null, transport: null, nudge: 1 });
  });
  it('tocando: salto vira seek', () => {
    expect(syncVideo({ t: 10, playing: true }, v(10.4, false), FPS)).toEqual({ seek: 10, transport: null, nudge: 1 });
    expect(syncVideo({ t: 10, playing: true }, v(10.4, false), FPS, 2).seek).toBeNull();
  });
  it('tocando: atraso pequeno acerta pela velocidade, sem seek, e converge', () => {
    for (const speed of [0.25, 1, 2]) {
      let host = 10, video = 9.85;
      for (let i = 0; i < 24 * 4; i++) {
        const a = syncVideo({ t: host, playing: true }, v(video, false), FPS, speed);
        expect(a.seek).toBeNull();
        expect(Math.abs(a.nudge - 1)).toBeLessThanOrEqual(0.15);
        host += speed / 24; video += (speed * a.nudge) / 24;
      }
      expect(Math.abs(host - video)).toBeLessThan(speed < 1 ? 0.06 : 1 / FPS);
    }
  });
  it('tocando com o vídeo parado: dá play', () => {
    expect(syncVideo({ t: 10, playing: true }, v(10, true), FPS).transport).toBe('play');
  });
  it('parado: pausa o vídeo e vai ao frame exato', () => {
    expect(syncVideo({ t: 3.5, playing: false }, v(3.4, false), FPS)).toEqual({ seek: 3.5, transport: 'pause', nudge: 1 });
  });
  it('parado e já no ponto: nada a fazer', () => {
    expect(syncVideo({ t: 3.5, playing: false }, v(3.5, true), FPS)).toEqual({ seek: null, transport: null, nudge: 1 });
  });
});

describe('RateLimiter', () => {
  it('deixa passar ~60/s e segura o excesso', () => {
    const r = new RateLimiter(1000 / 60);
    expect(r.take(0)).toBe(true);
    expect(r.take(5)).toBe(false);
    expect(r.take(16.7)).toBe(true);
    expect(r.take(20)).toBe(false);
    expect(r.take(40)).toBe(true);
  });
});
