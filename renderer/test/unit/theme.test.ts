import { describe, expect, it } from 'vitest';
import { themeVars } from '../../src/layout/theme';

describe('themeVars (tema do host)', () => {
  it('mapeia o bloco ui para variáveis CSS', () => {
    const r = themeVars({ window: '#1b1b1d', border: 'rgba(255,255,255,0.09)', accent: '#4c8dff', dark: true });
    expect(r.vars).toEqual({ '--ui-window': '#1b1b1d', '--ui-border': 'rgba(255,255,255,0.09)', '--ui-accent': '#4c8dff' });
    expect(r.dark).toBe(true);
  });
  it('aceita rgb() com espaços', () => {
    expect(themeVars({ text: 'rgb(232, 232, 234)' }).vars['--ui-text']).toBe('rgb(232, 232, 234)');
  });
  it('ignora valores que não são cor (nada de injetar CSS)', () => {
    const r = themeVars({ window: 'url(http://x)', surface: 'red; background: blue', text: 5, accent: 'var(--x)' });
    expect(r.vars).toEqual({});
  });
  it('ignora chaves desconhecidas', () => {
    expect(themeVars({ foo: '#fff' }).vars).toEqual({});
  });
  it('entrada inválida devolve vazio e claro', () => {
    expect(themeVars(null)).toEqual({ vars: {}, dark: false });
    expect(themeVars('x')).toEqual({ vars: {}, dark: false });
  });
});
