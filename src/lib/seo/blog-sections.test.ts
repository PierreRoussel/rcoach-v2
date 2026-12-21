import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { blogCategorySchema } from '@/lib/seo/blog-meta'
import { BLOG_SECTIONS, groupBlogPostsBySection } from '@/lib/seo/blog-sections'

const BLOG_DIR = path.resolve(__dirname, '../../content/blog')

describe('thèmes du blog (un H2 par thème sur /blog)', () => {
  it('couvre chaque catégorie d’article, avec des ancres uniques', () => {
    expect(BLOG_SECTIONS.map((section) => section.category).sort()).toEqual(
      [...blogCategorySchema.options].sort(),
    )
    expect(new Set(BLOG_SECTIONS.map((section) => section.id)).size).toBe(BLOG_SECTIONS.length)
  })

  it('range chaque article MDX dans un thème, dans l’ordre reçu', () => {
    const posts = fs
      .readdirSync(BLOG_DIR)
      .filter((file) => file.endsWith('.mdx'))
      .map((file) => ({
        slug: file.replace(/\.mdx$/, ''),
        category: /category: '([a-z]+)'/.exec(fs.readFileSync(path.join(BLOG_DIR, file), 'utf8'))?.[1] as
          | 'nutrition'
          | 'musculation'
          | 'coaching'
          | 'general',
      }))
    const sections = groupBlogPostsBySection(posts)
    expect(sections.flatMap((section) => section.posts)).toHaveLength(posts.length)
    expect(sections[0].title).toBe('Musculation')
    for (const section of sections) {
      expect(section.posts.every((post) => post.category === section.category)).toBe(true)
    }
  })

  it('omet les thèmes sans article', () => {
    const sections = groupBlogPostsBySection([
      { slug: 'b', category: 'nutrition' as const },
      { slug: 'a', category: 'nutrition' as const },
    ])
    expect(sections).toHaveLength(1)
    expect(sections[0].posts.map((post) => post.slug)).toEqual(['b', 'a'])
  })
})
