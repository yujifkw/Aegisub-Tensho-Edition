/** Visões do preview: nome, tamanho do player e plataforma (que escolhe as regras de renderização). */

export type ViewName =
  | 'desktop' | 'theater' | 'fullscreen'
  | 'mweb-portrait' | 'mweb-landscape'
  | 'app-android' | 'app-ios';

export type PlatformId = 'pc' | 'mweb' | 'android' | 'ios';

export const VIEW_NAMES: ViewName[] = [
  'desktop', 'theater', 'fullscreen', 'mweb-portrait', 'mweb-landscape', 'app-android', 'app-ios',
];

/** Tamanho exato do player em cada visão (medido nas capturas reais; os apps usam o da paisagem do mweb). */
export const VIEW_SIZE: Record<ViewName, { width: number; height: number }> = {
  desktop: { width: 1337.25, height: 752.203125 },
  theater: { width: 1905, height: 911 },
  fullscreen: { width: 1920, height: 1080 },
  'mweb-portrait': { width: 412, height: 231.75 },
  'mweb-landscape': { width: 915, height: 412 },
  'app-android': { width: 915, height: 412 },
  'app-ios': { width: 915, height: 412 },
};

export function platformOf(view: ViewName): PlatformId {
  switch (view) {
    case 'mweb-portrait': case 'mweb-landscape': return 'mweb';
    case 'app-android': return 'android';
    case 'app-ios': return 'ios';
    default: return 'pc';
  }
}

/** Visões de celular (moldura de aparelho na página). */
export function isMobileView(view: ViewName): boolean {
  return platformOf(view) !== 'pc';
}

/** Visões que vêm de documentação, não de captura (selo "aproximado"). */
export function isApproximate(view: ViewName): boolean {
  const p = platformOf(view);
  return p === 'android' || p === 'ios';
}
