import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  estimateReadingMinutesFromMdx,
  parseBlogPostMeta,
  stripMdxExports,
} from '@/lib/seo/blog-meta'
import { extractMdxH2Headings } from '@/lib/seo/blog-headings'

const SAMPLE_META = {
  title: 'Test article',
  description: 'Description utile pour le SEO du blog.',
  publishedAt: '2026-07-01',
  category: 'nutrition',
  tags: ['macros'],
  coverImage: '/blog/covers/test.webp',
  relatedSlugs: ['autre-article'],
}

describe('parseBlogPostMeta', () => {
  it('accepts extended frontmatter fields', () => {
    const parsed = parseBlogPostMeta(SAMPLE_META, 'test')
    expect(parsed.coverImage).toBe('/blog/covers/test.webp')
    expect(parsed.relatedSlugs).toEqual(['autre-article'])
  })

  it('accepts an optional FAQ for FAQPage JSON-LD', () => {
    const parsed = parseBlogPostMeta(
      { ...SAMPLE_META, faq: [{ question: 'Q ?', answer: 'R.' }] },
      'test',
    )
    expect(parsed.faq).toEqual([{ question: 'Q ?', answer: 'R.' }])
  })

  it('accepts an optional updatedAt date', () => {
    expect(parseBlogPostMeta({ ...SAMPLE_META, updatedAt: '2026-12-01' }, 'test').updatedAt).toBe(
      '2026-12-01',
    )
    expect(parseBlogPostMeta(SAMPLE_META, 'test').updatedAt).toBeUndefined()
  })

  it('rejects invalid category', () => {
    expect(() =>
      parseBlogPostMeta({ ...SAMPLE_META, category: 'invalid' }, 'bad'),
    ).toThrow(/Invalid blog meta/)
  })
})

describe('blog MDX helpers', () => {
  it('extracts H2 headings with stable ids', () => {
    const source = `export const meta = { title: 'x', description: 'y', publishedAt: '2026-01-01', category: 'general', tags: [] }

## Pourquoi les macros comptent

## Par où commencer
`
    const headings = extractMdxH2Headings(source)
    expect(headings).toHaveLength(2)
    expect(headings[0]?.id).toBe('pourquoi-les-macros-comptent')
  })

  it('estimates reading time from body words', () => {
    const words = Array.from({ length: 400 }, () => 'mot').join(' ')
    const source = `export const meta = {}

${words}`
    expect(estimateReadingMinutesFromMdx(source)).toBe(2)
  })
})

describe('blog MDX corpus', () => {
  it('has no `# titre` line: BlogArticleLayout already renders the single <h1>', () => {
    const blogDir = path.resolve(__dirname, '../../content/blog')
    const files = fs.readdirSync(blogDir).filter((file) => file.endsWith('.mdx'))

    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      const body = stripMdxExports(fs.readFileSync(path.join(blogDir, file), 'utf8'))
      expect(body, file).not.toMatch(/^#\s/m)
    }
  })
})
