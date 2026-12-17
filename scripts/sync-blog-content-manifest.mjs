/**
 * Génère le manifeste headings / temps de lecture depuis les MDX (sans charger le plugin MDX).
 * Usage : node scripts/sync-blog-content-manifest.mjs
 */
import { writeFileSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const blogDir = join(ROOT, 'src/content/blog')
const outFile = join(ROOT, 'src/lib/seo/blog-content.manifest.ts')

function stripMdxExports(mdxSource) {
  return mdxSource.replace(/^export const meta = \{[\s\S]*?\}\s*/m, '').trim()
}

function slugifyHeading(title) {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function extractH2(mdxSource) {
  const body = stripMdxExports(mdxSource)
  const headings = []
  for (const line of body.split('\n')) {
    const match = /^##\s+(.+)$/.exec(line.trim())
    if (!match?.[1]) continue
    const title = match[1].replace(/\*\*/g, '').replace(/`/g, '').trim()
    if (!title) continue
    headings.push({ id: slugifyHeading(title), title })
  }
  return headings
}

function estimateReadingMinutes(mdxSource) {
  const body = stripMdxExports(mdxSource)
  const words = body.replace(/[#>*_`[\]()]/g, ' ').split(/\s+/).filter(Boolean)
  return Math.max(1, Math.ceil(words.length / 200))
}

function parseReadingMinutes(metaBlock) {
  const match = /readingMinutes:\s*(\d+)/.exec(metaBlock)
  return match ? Number(match[1]) : undefined
}

const entries = {}
for (const file of readdirSync(blogDir).filter((name) => name.endsWith('.mdx'))) {
  const slug = file.replace(/\.mdx$/, '')
  const raw = readFileSync(join(blogDir, file), 'utf8')
  const metaBlock = raw.match(/^export const meta = \{[\s\S]*?\}/m)?.[0] ?? ''
  const readingOverride = parseReadingMinutes(metaBlock)
  entries[slug] = {
    readingMinutes: readingOverride ?? estimateReadingMinutes(raw),
    headings: extractH2(raw),
  }
}

const output = `/* eslint-disable */
// Fichier généré par scripts/sync-blog-content-manifest.mjs — ne pas éditer à la main.
import type { BlogHeading } from '@/lib/seo/blog-headings'

export type BlogContentManifestEntry = {
  readingMinutes: number
  headings: BlogHeading[]
}

export const blogContentManifest: Record<string, BlogContentManifestEntry> = ${JSON.stringify(entries, null, 2)} as const
`

writeFileSync(outFile, output)
console.log('wrote', outFile, Object.keys(entries).length, 'posts')