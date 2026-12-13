import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { listCatalogSessionPrerenderPaths } from './catalog-session-slugs.mjs'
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

export function listPublicPrerenderPaths() {
  const blogPaths = listBlogSlugs().map((slug) => `/blog/${slug}`)
  return [
    ...MARKETING_STATIC_PATHS,
    ...listExerciseCatalogStaticPaths(),
    ...blogPaths,
    ...listCatalogSessionPrerenderPaths(),
  ]
}

export async function listPublicPrerenderPathsAsync() {
  const catalogPaths = await fetchExerciseCatalogPrerenderPaths()
  const blogPaths = listBlogSlugs().map((slug) => `/blog/${slug}`)
  return [
    ...new Set([
      ...MARKETING_STATIC_PATHS,
      ...catalogPaths,
      ...blogPaths,
      ...listCatalogSessionPrerenderPaths(),
    ]),
  ]
}
