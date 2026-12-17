/**
 * Génère les manifestes headings / temps de lecture depuis les MDX du blog et du
 * centre d'aide (sans charger le plugin MDX).
 * Usage : node scripts/sync-blog-content-manifest.mjs
 */
import { writeFileSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const blogDir = join(ROOT, 'src/content/blog')
const outFile = join(ROOT, 'src/lib/seo/blog-content.manifest.ts')
const helpDir = join(ROOT, 'src/content/help')
const helpOutFile = join(ROOT, 'src/lib/help/help-content.manifest.ts')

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

function buildEntries(dir) {
  const entries = {}
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.mdx')).sort()) {
    const slug = file.replace(/\.mdx$/, '')
    const raw = readFileSync(join(dir, file), 'utf8')
    const metaBlock = raw.match(/^export const meta = \{[\s\S]*?\}/m)?.[0] ?? ''
    const readingOverride = parseReadingMinutes(metaBlock)
    entries[slug] = {
      readingMinutes: readingOverride ?? estimateReadingMinutes(raw),
      headings: extractH2(raw),
    }
  }
  return entries
}

function manifestSource(exportName, typeName, entries) {
  return `/* eslint-disable */
// Fichier généré par scripts/sync-blog-content-manifest.mjs — ne pas éditer à la main.
import type { BlogHeading } from '@/lib/seo/blog-headings'

export type ${typeName} = {
  readingMinutes: number
  headings: BlogHeading[]
}

export const ${exportName}: Record<string, ${typeName}> = ${JSON.stringify(entries, null, 2)} as const
`
}

const blogEntries = buildEntries(blogDir)
writeFileSync(outFile, manifestSource('blogContentManifest', 'BlogContentManifestEntry', blogEntries))
console.log('wrote', outFile, Object.keys(blogEntries).length, 'posts')

// Centre d'aide : une entrée par page, clé `<audience>/<slug>` (src/content/help/<audience>/<slug>.mdx).
const helpEntries = {}
for (const audience of readdirSync(helpDir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const entries = buildEntries(join(helpDir, audience.name))
  for (const [slug, entry] of Object.entries(entries)) {
    helpEntries[`${audience.name}/${slug}`] = entry
  }
}
writeFileSync(helpOutFile, manifestSource('helpContentManifest', 'HelpContentManifestEntry', helpEntries))
console.log('wrote', helpOutFile, Object.keys(helpEntries).length, 'help articles')
