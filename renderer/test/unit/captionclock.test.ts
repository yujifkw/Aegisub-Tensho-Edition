import { describe, expect, it } from 'vitest';
import { CaptionClock, isStalled, type MediaSnapshot } from '../../src/time/captionclock';
import { syncVideo } from '../../src/time/hostclock';

const play = (t: number, extra: Partial<MediaSnapshot> = {}): MediaSnapshot =>
  ({ currentTime: t, seeking: false, readyState: 4, paused: false, ...extra });

describe('CaptionClock (legenda segue o quadro mostrado)', () => {
  it('toca: acompanha o currentTime', () => {
    const c = new CaptionClock();
    expect(c.read(play(1))).toBe(1);
    expect(c.read(play(1.5))).toBe(1.5);
  });
  it('waiting: o tempo das legendas para e volta em sincronia', () => {
    const c = new CaptionClock();
    c.read(play(10));
    // buffer vazio: o evento waiting ligou a flag, mas o currentTime ainda pode andar (relógio do host/seek)
    expect(c.read(play(10.4, { waiting: true, readyState: 2 }))).toBe(10);
    expect(c.read(play(11, { waiting: true, readyState: 2 }))).toBe(10);
    // `playing`: o buffer voltou
    expect(c.read(play(10.1))).toBe(10.1);
  });
  it('readyState baixo tocando conta como travado, mesmo sem o evento', () => {
    const c = new CaptionClock();
    c.read(play(5));
    expect(c.read(play(5.8, { readyState: 1 }))).toBe(5);
  });
  it('seek em curso: o currentTime já é o destino, mas a legenda espera o quadro (seeked)', () => {
    const c = new CaptionClock();
    c.read(play(20));
    expect(c.read(play(90, { seeking: true }))).toBe(20);
    expect(c.read(play(90))).toBe(90);
  });
  it('pausado segue o currentTime (passo de quadro)', () => {
    const c = new CaptionClock();
    c.read(play(3, { paused: true }));
    expect(c.read(play(3.04, { paused: true, readyState: 2 }))).toBe(3.04);
  });
  it('primeira leitura nunca fica em 0 por causa de um seek inicial', () => {
    const c = new CaptionClock();
    expect(c.read(play(42, { seeking: true }))).toBe(42);
  });
  it('reset volta a seguir o vídeo', () => {
    const c = new CaptionClock();
    c.read(play(1));
    c.reset();
    expect(c.read(play(7, { seeking: true }))).toBe(7);
  });
  it('isStalled: fim do vídeo e pausa não são travamento', () => {
    expect(isStalled(play(1, { paused: true, readyState: 1 }))).toBe(false);
    expect(isStalled(play(1, { ended: true, readyState: 1 }))).toBe(false);
  });
});

describe('syncVideo com vídeo pesado', () => {
  const v = (currentTime: number, extra = {}) => ({ currentTime, paused: false, hasVideo: true, ...extra });
  it('seek em curso: não reinicia o seek a cada mensagem do host', () => {
    expect(syncVideo({ t: 10.05, playing: true }, v(10, { seeking: true }), 24)).toEqual({ seek: null, transport: null, nudge: 1 });
  });
  it('esperando dados: espera o buffer em vez de refazer o seek', () => {
    expect(syncVideo({ t: 10.5, playing: true }, v(10, { stalled: true }), 24)).toEqual({ seek: null, transport: null, nudge: 1 });
  });
  it('o usuário pulou para longe: interrompe e vai ao novo ponto', () => {
    expect(syncVideo({ t: 60, playing: true }, v(10, { stalled: true }), 24)).toEqual({ seek: 60, transport: null, nudge: 1 });
  });
});
