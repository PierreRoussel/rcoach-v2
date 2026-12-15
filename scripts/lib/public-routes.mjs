import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  fetchCatalogSessionPrerenderPaths,
  listCatalogSessionPrerenderPaths,
} from './catalog-session-slugs.mjs'
import {
  EXERCISE_CATALOG_GROUP_PATHS,
  fetchExerciseCatalogPrerenderPaths,
} from './exercise-catalog-paths.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const blogDir = path.resolve(__dirname, '../../src/content/blog')

export function listBlogSlugs() {
  if (!fs.existsSync(blogDir)) {
    return []
  }

  return fs
    .readdirSync(blogDir)
    .filter((file) => file.endsWith('.mdx'))
    .map((file) => file.replace(/\.mdx$/, ''))
    .sort()
}

export const MARKETING_STATIC_PATHS = [
  '/',
  '/fonctionnalites',
  '/outils',
  '/outils/bmr',
  '/outils/dej',
  '/outils/img',
  '/application-musculation',
  '/generateur-entrainement',
  '/application-nutrition',
  '/pour-les-coachs',
  '/tarifs',
  '/blog',
  '/help',
  '/about',
  '/legal/privacy',
  '/legal/terms',
  '/legal/cgv',
  '/legal/mentions-legales',
  '/modeles-seance',
]

export function listExerciseCatalogStaticPaths() {
  return ['/exercices', ...EXERCISE_CATALOG_GROUP_PATHS]
}

/**
 * Chemins publics (sitemap, _routes.json). `catalogSessionPaths` : chemins
 * `/modeles-seance/<slug>` résolus au build (fallback statique par défaut).
 */
export function listPublicPrerenderPaths(
  catalogSessionPaths = listCatalogSessionPrerenderPaths(),
) {
  const blogPaths = listBlogSlugs().map((slug) => `/blog/${slug}`)
  return [
    ...new Set([
      ...MARKETING_STATIC_PATHS,
      ...listExerciseCatalogStaticPaths(),
      ...blogPaths,
      ...catalogSessionPaths,
    ]),
  ]
}

/** Comme `listPublicPrerenderPaths`, avec les slugs publiés du catalogue lus dans Hasura. */
export async function listPublicSitemapPathsAsync() {
  return listPublicPrerenderPaths(await fetchCatalogSessionPrerenderPaths())
}

export async function listPublicPrerenderPathsAsync() {
  const [catalogPaths, catalogSessionPaths] = await Promise.all([
    fetchExerciseCatalogPrerenderPaths(),
    fetchCatalogSessionPrerenderPaths(),
  ])
  const blogPaths = listBlogSlugs().map((slug) => `/blog/${slug}`)
  return [
    ...new Set([
      ...MARKETING_STATIC_PATHS,
      ...catalogPaths,
      ...blogPaths,
      ...catalogSessionPaths,
    ]),
  ]
}
