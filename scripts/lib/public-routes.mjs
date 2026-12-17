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

/**
 * Métadonnées des articles lues dans `export const meta = {…}` (littéral objet
 * du dépôt, évalué tel quel — même source que le site).
 */
export function listBlogPosts() {
  return listBlogSlugs().map((slug) => {
    const source = fs.readFileSync(path.join(blogDir, `${slug}.mdx`), 'utf8')
    const literal = /^export const meta = (\{[\s\S]*?\n\})/m.exec(source)?.[1]
    if (!literal) {
      throw new Error(`Blog post "${slug}" has no \`export const meta\` block.`)
    }
    const meta = new Function(`return (${literal})`)()
    return {
      slug,
      title: String(meta.title),
      description: String(meta.description),
      publishedAt: String(meta.publishedAt),
      updatedAt: meta.updatedAt ? String(meta.updatedAt) : undefined,
      faq: Array.isArray(meta.faq)
        ? meta.faq.map((item) => ({ question: String(item.question), answer: String(item.answer) }))
        : undefined,
      source,
    }
  })
}

/** `lastmod` du sitemap : uniquement les dates réelles des articles. */
export function listSitemapLastmodByPath(posts = listBlogPosts()) {
  return Object.fromEntries(
    posts.map((post) => [`/blog/${post.slug}`, post.updatedAt ?? post.publishedAt]),
  )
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

/**
 * Sitemap = toutes les pages prérendues (fiches exercices et modèles de séance
 * lus dans Hasura inclus), pour que chaque page indexable y figure.
 */
export async function listPublicSitemapPathsAsync() {
  return listPublicPrerenderPathsAsync()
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
