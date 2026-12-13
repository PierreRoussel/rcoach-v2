/** Stable slugs — garder alignés avec src/content/catalog/official-session-templates.ts */
export const CATALOG_SESSION_SLUGS = [
  'full-body-debutant-30',
  'haut-du-corps-intermediaire-40',
]

export function listCatalogSessionPrerenderPaths() {
  return CATALOG_SESSION_SLUGS.map((slug) => `/modeles-seance/${slug}`)
}