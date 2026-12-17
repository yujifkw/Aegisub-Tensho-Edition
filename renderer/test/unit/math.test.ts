import { describe, expect, it } from 'vitest';
import {
  anchorOf, backgroundCss, baseFontSize, edgeShadow, fontScalePercent, parseHex, posPercent,
  rgbaCss, segmentFontSize, textAlignOf, textColorCss, windowBox,
} from '../../src/layout/math';

describe('fonte', () => {
  it('base = altura / 22,5 com a altura arredondada', () => {
    expect(baseFontSize(752.203125)).toBeCloseTo(33.4222, 4);
    expect(baseFontSize(911)).toBeCloseTo(40.4889, 4);
    expect(baseFontSize(1080)).toBe(48);
  });
  it('escala do pen: 75 + sz/4 por cento', () => {
    expect(fontScalePercent(undefined)).toBe(100);
    expect(fontScalePercent(0)).toBe(75);
    expect(fontScalePercent(300)).toBe(150);
    expect(fontScalePercent(500)).toBe(200);
    expect(fontScalePercent(900)).toBe(300);
    expect(segmentFontSize(33.4222, 0)).toBeCloseTo(25.0667, 3);
    expect(segmentFontSize(33.4222, 900)).toBeCloseTo(100.267, 3);
  });
});

describe('posição', () => {
  it('percentual = 2 + v × 0,96', () => {
    expect(posPercent(0)).toBe(2);
    expect(posPercent(2)).toBeCloseTo(3.92, 6);
    expect(posPercent(9)).toBeCloseTo(10.64, 6);
    expect(posPercent(100)).toBe(98);
  });
  it('ponto de âncora: linha e coluna', () => {
    expect(anchorOf(0)).toEqual({ row: 'top', col: 'left' });
    expect(anchorOf(4)).toEqual({ row: 'middle', col: 'center' });
    expect(anchorOf(8)).toEqual({ row: 'bottom', col: 'right' });
  });
  it('janela de cima à esquerda', () => {
    const b = windowBox(0, 2, 9);
    expect(b.classes).toEqual(['ytp-caption-window-top']);
    expect(b.style).toEqual({ top: '10.64%', left: '3.92%', 'max-width': '94.08%' });
  });
  it('janela de baixo no centro e da direita', () => {
    expect(windowBox(7, 50, 100).style).toEqual({ bottom: '2%', left: '50%', 'max-width': '96%' });
    const r = windowBox(8, 100, 100);
    expect(r.style).toEqual({ bottom: '2%', right: '2%', 'max-width': '96%' });
  });
  it('centro encolhe o max-width perto das bordas (2 × distância − margem)', () => {
    expect(windowBox(4, 14, 50).style['max-width']).toBe('26.88%');
    expect(windowBox(4, 86, 50).style['max-width']).toBe('26.88%');
    expect(windowBox(4, 14, 50).classes).toEqual([]);
  });
  it('snapLeftToEdge zera o ah só da coluna esquerda', () => {
    expect(windowBox(3, 4, 50, true).style['left']).toBe('2%');
    expect(windowBox(4, 14, 50, true).style['left']).toBe('15.44%');
  });
  it('ju: 0 esquerda, 1 direita, 2 centro', () => {
    expect([0, 1, 2].map(textAlignOf)).toEqual(['left', 'right', 'center']);
  });
});

describe('cor', () => {
  it('hex e alfa', () => {
    expect(parseHex('#FEFEFE', [0, 0, 0])).toEqual([254, 254, 254]);
    expect(parseHex('#fa0', [0, 0, 0])).toEqual([255, 170, 0]);
    expect(parseHex(undefined, [8, 8, 8])).toEqual([8, 8, 8]);
    expect(rgbaCss([1, 2, 3], 1)).toBe('rgb(1, 2, 3)');
    expect(rgbaCss([1, 2, 3], 254 / 255)).toBe('rgba(1, 2, 3, 0.996)');
  });
  it('texto e fundo com os padrões do player', () => {
    expect(textColorCss(undefined)).toBe('rgb(255, 255, 255)');
    expect(textColorCss({ id: 1, fc: '#FEFEFE', fo: 254, extra: {} })).toBe('rgba(254, 254, 254, 0.996)');
    expect(backgroundCss(undefined)).toBe('rgba(8, 8, 8, 0.75)');
    expect(backgroundCss({ id: 1, bo: 0, extra: {} })).toBe('rgba(8, 8, 8, 0)');
    expect(backgroundCss({ id: 1, bc: '#003399', bo: 127, extra: {} })).toBe('rgba(0, 51, 153, 0.498)');
  });
});

describe('bordas (et/ec)', () => {
  const b = 33.4222;
  it('glow: 5 camadas de blur base/16', () => {
    const s = edgeShadow(3, '#000000', b)!;
    expect(s.match(/rgb\(0, 0, 0\) 0px 0px 2\.0889px/g)).toHaveLength(5);
  });
  it('sombra suave: deslocamento base/16, blur 3/32, 4/32 e 5/32 da base', () => {
    expect(edgeShadow(4, '#000000', b)).toBe(
      'rgb(0, 0, 0) 2.0889px 2.0889px 3.1333px, rgb(0, 0, 0) 2.0889px 2.0889px 4.1778px, rgb(0, 0, 0) 2.0889px 2.0889px 5.2222px');
  });
  it('sombra dura: base/32 + k, com mais camadas em fontes grandes', () => {
    expect(edgeShadow(1, '#000000', b)).toBe('rgb(0, 0, 0) 1.0444px 1.0444px, rgb(0, 0, 0) 2.0444px 2.0444px, rgb(0, 0, 0) 3.0444px 3.0444px');
    expect(edgeShadow(1, '#000000', 48)!.match(/1\.5px|2\.5px|3\.5px|4\.5px/g)).toHaveLength(8);
  });
  it('chanfro: ±base/32', () => {
    expect(edgeShadow(2, '#000000', b)).toBe('rgb(0, 0, 0) 1.0444px 1.0444px, rgb(0, 0, 0) -1.0444px -1.0444px');
  });
  it('sem et não há sombra; cor da borda é respeitada', () => {
    expect(edgeShadow(undefined, '#000000', b)).toBeUndefined();
    expect(edgeShadow(3, '#FFA500', b)).toContain('rgb(255, 165, 0)');
  });
});
