// Tema do host (Aegisub Tensho Edition): o bloco `ui` do tema vira variáveis CSS da página.
// Função pura: o main.ts só aplica o resultado em document.documentElement.

const KEYS = ['window', 'surface', 'surface2', 'text', 'text2', 'border', 'accent'] as const;

/** `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb(...)` e `rgba(...)` com só números, vírgulas, pontos e %. Nada de url(), var() etc. */
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*[0-9.]+%?\s*(,\s*[0-9.]+%?\s*){2,3}\))$/i;

export interface ThemeApplication {
  vars: Record<string, string>;
  /** Tema escuro? (vira `color-scheme`) */
  dark: boolean;
}

/** Converte o `ui` recebido do host. Cores inválidas ou desconhecidas são ignoradas (ficam as do CSS). */
export function themeVars(ui: unknown): ThemeApplication {
  const vars: Record<string, string> = {};
  let dark = false;
  if (ui && typeof ui === 'object') {
    const o = ui as Record<string, unknown>;
    for (const k of KEYS) {
      const v = o[k];
      if (typeof v === 'string' && SAFE_COLOR.test(v.trim())) vars[`--ui-${k}`] = v.trim();
    }
    dark = o.dark === true;
  }
  return { vars, dark };
}
