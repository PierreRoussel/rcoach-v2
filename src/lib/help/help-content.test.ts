import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { helpContentManifest } from '@/lib/help/help-content.manifest'
import { COACH_HELP_SLUGS, parseHelpArticleMeta } from '@/lib/help/help-meta'
import { extractMdxH2Headings } from '@/lib/seo/blog-headings'

import {
  listHelpCoachArticles,
  listHelpPaths,
  listPublicPrerenderPaths,
  listSitemapLastmodByPath,
} from '../../../scripts/lib/public-routes.mjs'
import { appendLlmsHelpSection, buildCloudflareRoutesJson } from '../../../scripts/lib/seo-deploy.mjs'

/**
 * Garde-fous du contenu réel `src/content/help/coach/*.mdx` (le plugin MDX
 * n'est pas chargé par Vitest : on lit les sources comme le fait le build).
 */
const COACH_DIR = path.resolve(__dirname, '../../content/help/coach')
const ROUTE_TREE = fs.readFileSync(path.resolve(__dirname, '../../routeTree.gen.ts'), 'utf8')

const EXPECTED_SLUGS: readonly string[] = COACH_HELP_SLUGS

const sources = fs
  .readdirSync(COACH_DIR)
  .filter((file) => file.endsWith('.mdx'))
  .map((file) => {
    const slug = file.replace(/\.mdx$/, '')
    const raw = fs.readFileSync(path.join(COACH_DIR, file), 'utf8')
    const literal = /^export const meta = (\{[\s\S]*?\n\})/m.exec(raw)?.[1]
    if (!literal) throw new Error(`${slug}: meta manquante`)
    const meta = parseHelpArticleMeta(new Function(`return (${literal})`)(), `coach/${slug}`)
    const body = raw.slice(raw.indexOf(literal) + literal.length)
    return { slug, raw, body, meta }
  })

describe('coach help content', () => {
  it('ships the 12 coach help pages in sidebar order', () => {
    const ordered = [...sources].sort((a, b) => a.meta.order - b.meta.order).map((s) => s.slug)
    expect(ordered).toEqual(EXPECTED_SLUGS)
    expect(listHelpCoachArticles().map((article) => article.slug)).toEqual(EXPECTED_SLUGS)
  })

  it('has unique orders and resolvable related slugs', () => {
    const orders = sources.map((s) => s.meta.order)
    expect(new Set(orders).size).toBe(orders.length)
    for (const { slug, meta } of sources) {
      for (const related of meta.relatedSlugs) {
        expect(EXPECTED_SLUGS, `${slug} → ${related}`).toContain(related)
        expect(related).not.toBe(slug)
      }
    }
  })

  it('links only to existing help pages and never renders a second H1', () => {
    for (const { slug, body } of sources) {
      expect(body, `${slug} : pas de # titre`).not.toMatch(/^# /m)
      for (const match of body.matchAll(/\]\(\/help\/coach\/([^)#?]+)/g)) {
        expect(EXPECTED_SLUGS, `${slug} → ${match[1]}`).toContain(match[1])
      }
    }
  })

  it('points « Ouvrir » buttons to existing app routes', () => {
    for (const { slug, meta } of sources) {
      for (const screen of meta.screens) {
        const routePath = screen.path.split('?')[0]
        expect(ROUTE_TREE, `${slug} → ${routePath}`).toContain(`'${routePath}':`)
      }
    }
  })

  it('keeps the headings manifest in sync (npm run sync:blog-content)', () => {
    expect(Object.keys(helpContentManifest).sort()).toEqual(
      sources.map((s) => `coach/${s.slug}`).sort(),
    )
    for (const { slug, raw } of sources) {
      expect(helpContentManifest[`coach/${slug}`]!.headings).toEqual(extractMdxH2Headings(raw))
    }
  })
})

describe('coach help in sitemap and prerender', () => {
  it('prerenders the help index and every page', () => {
    const paths = listPublicPrerenderPaths([])
    expect(paths).toContain('/help')
    for (const helpPath of listHelpPaths()) {
      expect(paths).toContain(helpPath)
    }
    expect(listHelpPaths()[0]).toBe('/help/coach')
  })

  it('uses updatedAt as sitemap lastmod', () => {
    const lastmod = listSitemapLastmodByPath()
    expect(lastmod['/help/coach/demarrer']).toBe('2026-12-17')
  })
})

describe('coach help for Cloudflare and llms.txt', () => {
  it('covers help pages with a single /help/* wildcard', () => {
    const routes = buildCloudflareRoutesJson(['/', '/help', ...listHelpPaths()])
    expect(routes.exclude).toContain('/help/*')
    expect(routes.exclude).toContain('/help')
    expect(routes.exclude).not.toContain('/help/')
    expect(routes.exclude).not.toContain('/help/coach/demarrer')
  })

  it('adds (then replaces) a coach help section in llms.txt', () => {
    const articles = listHelpCoachArticles()
    const once = appendLlmsHelpSection('# RCoach\n\n## Blog articles\n\n- x\n', 'https://rcoach.fr/', articles)
    expect(once).toContain('## Coach help center')
    expect(once).toContain('https://rcoach.fr/help/coach/demarrer')
    expect(once).toContain('## Blog articles')
    expect(appendLlmsHelpSection(once, 'https://rcoach.fr', articles)).toBe(once)
  })
})
