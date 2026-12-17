import { describe, expect, it } from 'vitest'

import { listBlogSlugs } from '../../../scripts/lib/public-routes.mjs'
import { pickRelatedPosts } from '@/lib/seo/blog-related'

const posts = [
  { slug: 'a', category: 'nutrition', publishedAt: '2026-01-01' },
  { slug: 'b', category: 'nutrition', publishedAt: '2026-03-01' },
  { slug: 'c', category: 'musculation', publishedAt: '2026-05-01' },
  { slug: 'd', category: 'musculation', publishedAt: '2026-02-01' },
  { slug: 'e', category: 'coaching', publishedAt: '2026-06-01' },
]

describe('pickRelatedPosts', () => {
  it('keeps the curated relatedSlugs first, then the same category, then the most recent', () => {
    const post = { slug: 'a', category: 'nutrition', publishedAt: '2026-01-01', relatedSlugs: ['d', 'inconnu'] }
    expect(pickRelatedPosts(post, posts).map((entry) => entry.slug)).toEqual(['d', 'b', 'e'])
  })

  it('never returns the article itself nor duplicates', () => {
    const post = { slug: 'c', category: 'musculation', publishedAt: '2026-05-01', relatedSlugs: ['c', 'd', 'd'] }
    const slugs = pickRelatedPosts(post, posts, 4).map((entry) => entry.slug)
    expect(slugs).toEqual(['d', 'e', 'b', 'a'])
  })
})

describe('blog relatedSlugs', () => {
  it('only reference existing articles', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const slugs = new Set(listBlogSlugs())
    const blogDir = path.resolve(__dirname, '../../content/blog')
    for (const slug of slugs) {
      const source = fs.readFileSync(path.join(blogDir, `${slug}.mdx`), 'utf8')
      const related = /relatedSlugs:\s*\[([^\]]*)\]/.exec(source)?.[1] ?? ''
      for (const match of related.matchAll(/'([^']+)'/g)) {
        expect(slugs.has(match[1]!), `${slug} → ${match[1]}`).toBe(true)
      }
    }
  })
})
