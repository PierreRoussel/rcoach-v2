/**
 * Balises SEO par défaut de `index.html` (et celles figées par le prérendu),
 * marquées `data-static-head`. Elles servent aux robots sans JavaScript ; au
 * démarrage de l’app (`main.tsx`) on les retire, car React 19 ajoute celles de
 * `PageMeta` dans `<head>` sans enlever les anciennes (doublons de description
 * et de canonical, y compris celui de l’accueil servi en repli SPA).
 */
export const STATIC_HEAD_ATTRIBUTE = 'data-static-head'

/** Sélecteur des balises gérées par `PageMeta` — utilisé aussi par le prérendu. */
export const PAGE_META_HEAD_SELECTOR = [
  'title:not([data-default-title])',
  'meta[name="description"]',
  'meta[name="keywords"]',
  'meta[name="robots"]',
  'meta[name^="twitter:"]',
  'meta[property^="og:"]',
  'meta[property^="article:"]',
  'link[rel="canonical"]',
  'link[rel="alternate"][type="text/plain"]',
].join(', ')

type HeadLike = {
  querySelectorAll(selector: string): ArrayLike<{ remove(): void }>
}

export function removeStaticHeadDefaults(head: HeadLike): number {
  const stale = Array.from(head.querySelectorAll(`[${STATIC_HEAD_ATTRIBUTE}]`))
  for (const element of stale) {
    element.remove()
  }
  return stale.length
}
