import { describe, expect, it } from 'vitest';
import { RateLimiter, syncVideo } from '../../src/time/hostclock';

const FPS = 24;
const v = (currentTime: number, paused: boolean, hasVideo = true) => ({ currentTime, paused, hasVideo });

describe('syncVideo (relógio do host)', () => {
  it('sem vídeo não faz nada', () => {
    expect(syncVideo({ t: 5, playing: true }, v(0, true, false), FPS)).toEqual({ seek: null, transport: null });
  });
  it('tocando: não mexe se a diferença é menor que 1 frame', () => {
    expect(syncVideo({ t: 10, playing: true }, v(10.03, false), FPS)).toEqual({ seek: null, transport: null });
  });
  it('tocando: corrige se passa de 1 frame', () => {
    expect(syncVideo({ t: 10, playing: true }, v(10.1, false), FPS)).toEqual({ seek: 10, transport: null });
  });
  it('tocando com o vídeo parado: dá play', () => {
    expect(syncVideo({ t: 10, playing: true }, v(10, true), FPS).transport).toBe('play');
  });
  it('parado: pausa o vídeo e vai ao frame exato', () => {
    expect(syncVideo({ t: 3.5, playing: false }, v(3.4, false), FPS)).toEqual({ seek: 3.5, transport: 'pause' });
  });
  it('parado e já no ponto: nada a fazer', () => {
    expect(syncVideo({ t: 3.5, playing: false }, v(3.5, true), FPS)).toEqual({ seek: null, transport: null });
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
