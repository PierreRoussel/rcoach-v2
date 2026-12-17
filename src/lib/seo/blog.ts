import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import type { ComponentType } from 'react'

import { blogContentManifest } from '@/lib/seo/blog-content.manifest'
import type { BlogHeading } from '@/lib/seo/blog-headings'
import {
  parseBlogPostMeta,
  type BlogPostMetaParsed,
} from '@/lib/seo/blog-meta'

export type BlogCategory = BlogPostMetaParsed['category']

export type BlogPostMeta = BlogPostMetaParsed

export type BlogPostSummary = BlogPostMeta & {
  slug: string
  readingMinutes: number
}

export type BlogPost = BlogPostSummary & {
  Content: ComponentType
  headings: BlogHeading[]
}

// Métadonnées seules en eager (listes, sitemap, balises) ; le corps MDX de chaque
// article est un chunk chargé à la demande par le loader de la route article.
const blogMetaModules = import.meta.glob<BlogPostMeta>('../../content/blog/*.mdx', {
  eager: true,
  import: 'meta',
  // Requête distincte : instance de module séparée, dont seul `meta` est conservé
  // (le composant MDX est éliminé du chunk par le tree-shaking).
  query: '?meta',
})

const blogContentLoaders = import.meta.glob<ComponentType>('../../content/blog/*.mdx', {
  import: 'default',
})

function slugFromPath(path: string): string {
  const match = path.match(/\/([^/]+)\.mdx$/)
  if (!match?.[1]) {
    throw new Error(`Invalid blog path: ${path}`)
  }
  return match[1]
}

function manifestForSlug(slug: string): { readingMinutes: number; headings: BlogHeading[] } {
  const entry = blogContentManifest[slug]
  if (!entry) {
    throw new Error(`Missing blog content manifest entry for slug: ${slug}`)
  }
  return entry
}

export function getBlogHeadingsForSlug(slug: string): BlogHeading[] {
  return manifestForSlug(slug).headings
}

function contentLoaderForSlug(slug: string) {
  return Object.entries(blogContentLoaders).find(([path]) => slugFromPath(path) === slug)?.[1]
}

export function getBlogPostSummaries(): BlogPostSummary[] {
  return Object.entries(blogMetaModules)
    .map(([path, rawMeta]) => {
      const slug = slugFromPath(path)
      const meta = parseBlogPostMeta(rawMeta, slug)
      const readingMinutes = meta.readingMinutes ?? manifestForSlug(slug).readingMinutes
      return { slug, ...meta, readingMinutes }
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
}

/** Article complet : métadonnées + corps MDX (chunk chargé à la demande). */
export async function loadBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  const summary = getBlogPostSummaries().find((post) => post.slug === slug)
  const loadContent = contentLoaderForSlug(slug)
  if (!summary || !loadContent) {
    return null
  }
  const Content = await loadContent()
  return { ...summary, headings: manifestForSlug(slug).headings, Content }
}

export function getBlogSlugs(): string[] {
  return getBlogPostSummaries().map((post) => post.slug)
}

export function getBlogCategoryLabel(category: BlogCategory): string {
  switch (category) {
    case 'nutrition':
      return 'Nutrition'
    case 'musculation':
      return 'Musculation'
    case 'coaching':
      return 'Coaching'
    default:
      return 'Général'
  }
}

export function formatBlogDate(isoDate: string): string {
  return format(new Date(isoDate), 'd MMMM yyyy', { locale: fr })
}

export function formatBlogReadingTime(minutes: number): string {
  return `${minutes} min de lecture`
}