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
import { listStaticPageLastmodByPath } from './static-lastmod.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const blogDir = path.resolve(__dirname, '../../src/content/blog')
const helpDir = path.resolve(__dirname, '../../src/content/help')

/** Centres d'aide publics (dossier `src/content/help/<audience>/`), dans l'ordre du sitemap. */
export const HELP_AUDIENCES = ['coach', 'athlete']

function listMdxSlugs(dir) {
  if (!fs.existsSync(dir)) {
    return []
  }
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.mdx'))
    .map((file) => file.replace(/\.mdx$/, ''))
    .sort()
}

/**
 * Littéral `export const meta = {…}` d'un MDX du dépôt, évalué tel quel (même
 * source que le site ; le bloc se ferme par `}` en colonne 0).
 */
function readMdxMeta(dir, slug, label) {
  const source = fs.readFileSync(path.join(dir, `${slug}.mdx`), 'utf8')
  const literal = /^export const meta = (\{[\s\S]*?\n\})/m.exec(source)?.[1]
  if (!literal) {
    throw new Error(`${label} "${slug}" has no \`export const meta\` block.`)
  }
  return new Function(`return (${literal})`)()
}

export function listBlogSlugs() {
  return listMdxSlugs(blogDir)
}

/**
 * Métadonnées des articles lues dans `export const meta = {…}` (littéral objet
 * du dépôt, évalué tel quel — même source que le site).
 */
export function listBlogPosts() {
  return listBlogSlugs().map((slug) => {
    const meta = readMdxMeta(blogDir, slug, 'Blog post')
    const source = fs.readFileSync(path.join(blogDir, `${slug}.mdx`), 'utf8')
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

/** Pages d'un centre d'aide (`src/content/help/<audience>/*.mdx`), triées par `order`. */
export function listHelpArticles(audience) {
  const dir = path.join(helpDir, audience)
  return listMdxSlugs(dir)
    .map((slug) => {
      const meta = readMdxMeta(dir, slug, 'Help article')
      return {
        audience,
        slug,
        path: `/help/${audience}/${slug}`,
        title: String(meta.title),
        description: String(meta.description),
        updatedAt: String(meta.updatedAt),
        order: Number(meta.order),
        source: fs.readFileSync(path.join(dir, `${slug}.mdx`), 'utf8'),
      }
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
}

/** Pages du centre d'aide coach (`src/content/help/coach/*.mdx`), triées par `order`. */
export function listHelpCoachArticles() {
  return listHelpArticles('coach')
}

/** Pages du centre d'aide athlète (`src/content/help/athlete/*.mdx`), triées par `order`. */
export function listHelpAthleteArticles() {
  return listHelpArticles('athlete')
}

/** Toutes les pages d'aide, centre par centre. */
export function listAllHelpArticles() {
  return HELP_AUDIENCES.flatMap((audience) => listHelpArticles(audience))
}

/** Sommaire + pages de chaque centre d'aide, pour le prérendu et le sitemap. */
export function listHelpPaths(articles = listAllHelpArticles()) {
  return HELP_AUDIENCES.flatMap((audience) => {
    const pages = articles.filter((article) => article.audience === audience)
    return pages.length > 0 ? [`/help/${audience}`, ...pages.map((article) => article.path)] : []
  })
}

/** Date la plus récente (AAAA-MM-JJ) d'une liste, ou `undefined`. */
function latestDate(dates) {
  return dates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date ?? '')).sort().at(-1)
}

/**
 * `lastmod` du sitemap : uniquement les dates réelles des articles. Le sommaire
 * d'un centre d'aide prend la date de sa page la plus récemment mise à jour.
 */
export function listSitemapLastmodByPath(posts = listBlogPosts(), helpArticles = listAllHelpArticles()) {
  const helpIndexes = HELP_AUDIENCES.map((audience) => [
    `/help/${audience}`,
    latestDate(helpArticles.filter((article) => article.audience === audience).map((article) => article.updatedAt)),
  ]).filter(([, date]) => date)

  return Object.fromEntries([
    ...posts.map((post) => [`/blog/${post.slug}`, post.updatedAt ?? post.publishedAt]),
    ...helpArticles.map((article) => [article.path, article.updatedAt]),
    ...helpIndexes,
  ])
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
  '/objectif/perte-de-poids',
  '/objectif/force',
  '/objectif/reprise',
  '/application-nutrition',
  '/pour-les-coachs',
  '/tarifs',
  '/parrainage',
  '/blog',
  '/help',
  '/about',
  '/legal/privacy',
  '/legal/terms',
  '/legal/cgv',
  '/legal/mentions-legales',
  '/legal/suppression-compte',
  '/legal/health-connect',
  '/modeles-seance',
  '/roadmap',
]

export function listExerciseCatalogStaticPaths() {
  return ['/exercices', ...EXERCISE_CATALOG_GROUP_PATHS]
}

/**
 * Tous les `lastmod` du sitemap (génération et reconstruction après prérendu) :
 * dates git des pages statiques et des hubs exercices, dates éditoriales du blog
 * et de l'aide. Fiches exercices et modèles : aucune date tant que l'API publique
 * Hasura ne l'expose pas.
 */
export function listAllSitemapLastmodByPath(posts = listBlogPosts()) {
  return {
    ...listStaticPageLastmodByPath([...MARKETING_STATIC_PATHS, ...listExerciseCatalogStaticPaths()]),
    ...listSitemapLastmodByPath(posts),
  }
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
      ...listHelpPaths(),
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
      ...listHelpPaths(),
      ...catalogSessionPaths,
    ]),
  ]
}
