import type { ComponentType } from 'react'

import { helpContentManifest } from '@/lib/help/help-content.manifest'
import {
  helpArticlePath,
  helpAudienceFromPath,
  parseHelpArticleMeta,
  type HelpArticleMeta,
  type HelpAudience,
} from '@/lib/help/help-meta'
import type { BlogHeading } from '@/lib/seo/blog-headings'
import { mdxSlugFromPath } from '@/lib/seo/mdx-content'

/** Page d'aide sans son texte : suffit aux sommaires et aux liens. */
export type HelpArticleSummary = HelpArticleMeta & {
  audience: HelpAudience
  slug: string
  path: string
  readingMinutes: number
  headings: BlogHeading[]
}

export type HelpArticle = HelpArticleSummary & { Content: ComponentType }

// Comme le blog : métadonnées seules en eager, texte de chaque page chargé à la demande.
// En eager, toute l'aide partait dans l'entrée du site.
const helpMetaModules = import.meta.glob<unknown>('../../content/help/*/*.mdx', {
  eager: true,
  import: 'meta',
  // Requête distincte : seule `meta` est gardée, le texte est éliminé du chunk.
  query: '?meta',
})

const helpContentLoaders = import.meta.glob<ComponentType>('../../content/help/*/*.mdx', {
  import: 'default',
})

function manifestEntry(audience: HelpAudience, slug: string) {
  const entry = helpContentManifest[`${audience}/${slug}`]
  if (!entry) {
    throw new Error(
      `Missing help content manifest entry for ${audience}/${slug} (npm run sync:blog-content)`,
    )
  }
  return entry
}

let cache: HelpArticleSummary[] | null = null

function loadHelpArticles(): HelpArticleSummary[] {
  if (cache) return cache
  cache = Object.entries(helpMetaModules)
    .map(([path, rawMeta]) => {
      const audience = helpAudienceFromPath(path)
      const slug = mdxSlugFromPath(path)
      const meta = parseHelpArticleMeta(rawMeta, `${audience}/${slug}`)
      const { headings, readingMinutes } = manifestEntry(audience, slug)
      return {
        ...meta,
        audience,
        slug,
        path: helpArticlePath(audience, slug),
        readingMinutes,
        headings,
      }
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
  return cache
}

/** Pages d'aide d'un public, triées par `order`. */
export function getHelpArticles(audience: HelpAudience): HelpArticleSummary[] {
  return loadHelpArticles().filter((article) => article.audience === audience)
}

function getHelpArticle(audience: HelpAudience, slug: string): HelpArticleSummary | null {
  return getHelpArticles(audience).find((article) => article.slug === slug) ?? null
}

/** Page complète : métadonnées et texte (chunk chargé à la demande). */
export async function loadHelpArticle(audience: HelpAudience, slug: string): Promise<HelpArticle | null> {
  const article = getHelpArticle(audience, slug)
  const load = Object.entries(helpContentLoaders).find(
    ([path]) => helpAudienceFromPath(path) === audience && mdxSlugFromPath(path) === slug,
  )?.[1]
  return article && load ? { ...article, Content: await load() } : null
}

/** Pages liées (`relatedSlugs`) résolues, en ignorant les slugs inconnus. */
export function getRelatedHelpArticles(article: HelpArticleSummary): HelpArticleSummary[] {
  return article.relatedSlugs
    .map((slug) => getHelpArticle(article.audience, slug))
    .filter((related): related is HelpArticleSummary => related !== null)
}

/** Page précédente / suivante dans l'ordre du sommaire. */
export function getAdjacentHelpArticles(article: HelpArticleSummary): {
  previous: HelpArticleSummary | null
  next: HelpArticleSummary | null
} {
  const articles = getHelpArticles(article.audience)
  const index = articles.findIndex((candidate) => candidate.slug === article.slug)
  return {
    previous: index > 0 ? articles[index - 1]! : null,
    next: index >= 0 && index < articles.length - 1 ? articles[index + 1]! : null,
  }
}
