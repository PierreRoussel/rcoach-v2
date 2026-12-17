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

export type HelpArticleModule = {
  default: ComponentType
  meta: unknown
}

export type HelpArticle = HelpArticleMeta & {
  audience: HelpAudience
  slug: string
  path: string
  readingMinutes: number
  headings: BlogHeading[]
  Content: ComponentType
}

const helpModules = import.meta.glob<HelpArticleModule>('../../content/help/*/*.mdx', {
  eager: true,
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

let cache: HelpArticle[] | null = null

function loadHelpArticles(): HelpArticle[] {
  if (cache) return cache
  cache = Object.entries(helpModules)
    .map(([path, module]) => {
      const audience = helpAudienceFromPath(path)
      const slug = mdxSlugFromPath(path)
      const meta = parseHelpArticleMeta(module.meta, `${audience}/${slug}`)
      const { headings, readingMinutes } = manifestEntry(audience, slug)
      return {
        ...meta,
        audience,
        slug,
        path: helpArticlePath(audience, slug),
        readingMinutes,
        headings,
        Content: module.default,
      }
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
  return cache
}

/** Pages d'aide d'un public, triées par `order`. */
export function getHelpArticles(audience: HelpAudience): HelpArticle[] {
  return loadHelpArticles().filter((article) => article.audience === audience)
}

export function getHelpArticle(audience: HelpAudience, slug: string): HelpArticle | null {
  return getHelpArticles(audience).find((article) => article.slug === slug) ?? null
}

/** Pages liées (`relatedSlugs`) résolues, en ignorant les slugs inconnus. */
export function getRelatedHelpArticles(article: HelpArticle): HelpArticle[] {
  return article.relatedSlugs
    .map((slug) => getHelpArticle(article.audience, slug))
    .filter((related): related is HelpArticle => related !== null)
}

/** Page précédente / suivante dans l'ordre du sommaire. */
export function getAdjacentHelpArticles(article: HelpArticle): {
  previous: HelpArticle | null
  next: HelpArticle | null
} {
  const articles = getHelpArticles(article.audience)
  const index = articles.findIndex((candidate) => candidate.slug === article.slug)
  return {
    previous: index > 0 ? articles[index - 1]! : null,
    next: index >= 0 && index < articles.length - 1 ? articles[index + 1]! : null,
  }
}
