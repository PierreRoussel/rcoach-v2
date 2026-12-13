#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const manifestPath = path.resolve(
  __dirname,
  '../src/content/catalog/generator-templates.manifest.json',
)

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
const slugs = new Set()
let errors = 0

if (!Array.isArray(manifest.templates) || manifest.templates.length === 0) {
  console.error('manifest: templates must be a non-empty array')
  process.exit(1)
}

for (const entry of manifest.templates) {
  const slug = entry.catalogSlug
  if (!slug || typeof slug !== 'string') {
    console.error('manifest: missing catalogSlug', entry)
    errors += 1
    continue
  }
  if (slugs.has(slug)) {
    console.error(`manifest: duplicate catalogSlug ${slug}`)
    errors += 1
  }
  slugs.add(slug)

  if (!entry.titleFr || typeof entry.sortOrder !== 'number') {
    console.error(`manifest: invalid display fields for ${slug}`)
    errors += 1
  }
}

if (errors > 0) {
  console.error(`verify-catalog-manifest: ${errors} error(s)`)
  process.exit(1)
}

console.log(
  `verify-catalog-manifest: OK (${slugs.size} slugs, version ${manifest.version ?? '?'})`,
)