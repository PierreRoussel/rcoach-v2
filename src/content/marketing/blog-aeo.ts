import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { SITE_URL } from '@/lib/seo/site'

function parseMetaField(content: string, field: string): string {
  const match = content.match(new RegExp(`${field}:\\s*'([^']*)'|"([^"]*)"`))
  return match?.[1] ?? match?.[2] ?? ''
}

function listBlogPostsFromDisk(): Array<{ slug: string; title: string; description: string; publishedAt: string }> {
  const dir = join(process.cwd(), 'src/content/blog')
  return readdirSync(dir)
    .filter((name) => name.endsWith('.mdx'))
    .map((name) => {
      const slug = name.replace(/\.mdx$/, '')
      const raw = readFileSync(join(dir, name), 'utf8')
      return {
        slug,
        title: parseMetaField(raw, 'title'),
        description: parseMetaField(raw, 'description'),
        publishedAt: parseMetaField(raw, 'publishedAt'),
      }
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
}

/** Lignes blog pour llms.txt (titres + descriptions courtes). */
export function buildBlogLlmsLines(): string[] {
  return listBlogPostsFromDisk().map((post) => {
    const url = `${SITE_URL}/blog/${post.slug}`
    return `- ${post.title}: ${url} — ${post.description}`
  })
}

export function buildBlogLlmsSection(): string {
  const lines = buildBlogLlmsLines()
  if (lines.length === 0) return ''
  return ['## Blog articles', '', ...lines].join('\n')
}