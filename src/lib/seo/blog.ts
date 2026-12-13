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

export type BlogPostModule = {
  default: ComponentType
  meta: BlogPostMeta
}

export type BlogPostSummary = BlogPostMeta & {
  slug: string
  readingMinutes: number
}

export type BlogPost = BlogPostSummary & {
  Content: ComponentType
  headings: BlogHeading[]
}

const blogModules = import.meta.glob<BlogPostModule>('../../content/blog/*.mdx', {
  eager: true,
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

export function getAllBlogPosts(): BlogPost[] {
  return Object.entries(blogModules)
    .map(([path, module]) => {
      const slug = slugFromPath(path)
      const meta = parseBlogPostMeta(module.meta, slug)
      const { headings, readingMinutes: manifestMinutes } = manifestForSlug(slug)
      const readingMinutes = meta.readingMinutes ?? manifestMinutes
      return {
        slug,
        ...meta,
        readingMinutes,
        headings,
        Content: module.default,
      }
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
}

export function getBlogPostSummaries(): BlogPostSummary[] {
  return getAllBlogPosts().map((post) => {
    const { Content: _content, headings: _headings, ...summary } = post
    void _content
    void _headings
    return summary
  })
}

export function getBlogPostBySlug(slug: string): BlogPost | null {
  return getAllBlogPosts().find((post) => post.slug === slug) ?? null
}

export function getBlogSlugs(): string[] {
  return getAllBlogPosts().map((post) => post.slug)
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