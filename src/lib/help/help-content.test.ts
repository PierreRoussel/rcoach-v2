import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { helpContentManifest } from '@/lib/help/help-content.manifest'
import {
  ATHLETE_HELP_SLUGS,
  COACH_HELP_SLUGS,
  helpAudienceSchema,
  parseHelpArticleMeta,
  type HelpAudience,
} from '@/lib/help/help-meta'
import { extractMdxH2Headings } from '@/lib/seo/blog-headings'

import {
  listHelpArticles,
  listHelpCoachArticles,
  listHelpPaths,
  listPublicPrerenderPaths,
  listSitemapLastmodByPath,
} from '../../../scripts/lib/public-routes.mjs'
import {
  appendLlmsFullHelpText,
  appendLlmsHelpSection,
  buildCloudflareRoutesJson,
} from '../../../scripts/lib/seo-deploy.mjs'

/**
 * Garde-fous du contenu réel `src/content/help/<audience>/*.mdx` (le plugin MDX
 * n'est pas chargé par Vitest : on lit les sources comme le fait le build).
 */
const ROUTE_TREE = fs.readFileSync(path.resolve(__dirname, '../../routeTree.gen.ts'), 'utf8')

const EXPECTED_SLUGS: Record<HelpAudience, readonly string[]> = {
  coach: COACH_HELP_SLUGS,
  athlete: ATHLETE_HELP_SLUGS,
}

function readSources(audience: HelpAudience) {
  const dir = path.resolve(__dirname, `../../content/help/${audience}`)
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.mdx'))
    .map((file) => {
      const slug = file.replace(/\.mdx$/, '')
      const raw = fs.readFileSync(path.join(dir, file), 'utf8')
      const literal = /^export const meta = (\{[\s\S]*?\n\})/m.exec(raw)?.[1]
      if (!literal) throw new Error(`${audience}/${slug}: meta manquante`)
      const meta = parseHelpArticleMeta(new Function(`return (${literal})`)(), `${audience}/${slug}`)
      const body = raw.slice(raw.indexOf(literal) + literal.length)
      return { slug, raw, body, meta }
    })
}

const ALL_SOURCES = helpAudienceSchema.options.flatMap((audience) =>
  readSources(audience).map((source) => ({ audience, ...source })),
)

describe.each(helpAudienceSchema.options)('%s help content', (audience) => {
  const expected = EXPECTED_SLUGS[audience]
  const sources = readSources(audience)

  it('ships every help page in sidebar order', () => {
    const ordered = [...sources].sort((a, b) => a.meta.order - b.meta.order).map((s) => s.slug)
    expect(ordered).toEqual(expected)
    expect(listHelpArticles(audience).map((article: { slug: string }) => article.slug)).toEqual(expected)
  })

  it('has unique orders and resolvable related slugs', () => {
    const orders = sources.map((s) => s.meta.order)
    expect(new Set(orders).size).toBe(orders.length)
    for (const { slug, meta } of sources) {
      for (const related of meta.relatedSlugs) {
        expect(expected, `${slug} → ${related}`).toContain(related)
        expect(related).not.toBe(slug)
      }
    }
  })

  it('never renders a second H1 and links only to existing help pages', () => {
    for (const { slug, body } of sources) {
      expect(body, `${slug} : pas de # titre`).not.toMatch(/^# /m)
      for (const match of body.matchAll(/\]\(\/help\/(coach|athlete)\/([^)#?]+)/g)) {
        expect(EXPECTED_SLUGS[match[1] as HelpAudience], `${slug} → ${match[0]}`).toContain(match[2])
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
})

describe('help content manifest', () => {
  it('stays in sync with the MDX sources (npm run sync:blog-content)', () => {
    expect(Object.keys(helpContentManifest).sort()).toEqual(
      ALL_SOURCES.map((s) => `${s.audience}/${s.slug}`).sort(),
    )
    for (const { audience, slug, raw } of ALL_SOURCES) {
      expect(helpContentManifest[`${audience}/${slug}`]!.headings).toEqual(extractMdxH2Headings(raw))
    }
  })

  it('links athlete pages only to public pages that exist', () => {
    for (const { audience, slug, body } of ALL_SOURCES) {
      for (const match of body.matchAll(/\]\((\/(?:legal|blog)\/[^)#?]+)/g)) {
        const routePath = match[1]!
        const exists =
          ROUTE_TREE.includes(`'${routePath}':`) ||
          (routePath.startsWith('/blog/') &&
            fs.existsSync(path.resolve(__dirname, `../../content${routePath}.mdx`)))
        expect(exists, `${audience}/${slug} → ${routePath}`).toBe(true)
      }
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
    expect(listHelpPaths()).toContain('/help/athlete')
    expect(listHelpPaths()).toContain('/help/athlete/seance-active')
  })

  it('uses updatedAt as sitemap lastmod', () => {
    const lastmod = listSitemapLastmodByPath()
    expect(lastmod['/help/coach/demarrer']).toBe('2026-12-17')
    expect(lastmod['/help/athlete/demarrer']).toBe('2026-12-18')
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

  it('adds a separate athlete section next to the coach one', () => {
    const coach = appendLlmsHelpSection('# RCoach\n', 'https://rcoach.fr', listHelpCoachArticles())
    const both = appendLlmsHelpSection(coach, 'https://rcoach.fr', listHelpArticles('athlete'), 'athlete')
    expect(both).toContain('## Coach help center')
    expect(both).toContain('## Athlete help center')
    expect(both).toContain('https://rcoach.fr/help/athlete/montre-health-connect')
    expect(appendLlmsHelpSection(both, 'https://rcoach.fr', listHelpArticles('athlete'), 'athlete')).toBe(both)
  })

  it('appends the full text of help pages to llms-full.txt', () => {
    const full = appendLlmsFullHelpText('# RCoach\n', 'https://rcoach.fr', listHelpArticles('athlete'))
    expect(full).toContain('# Full text of help center pages (French)')
    expect(full).toContain('URL: https://rcoach.fr/help/athlete/seance-active')
    expect(full).toContain('### Le calculateur de disques')
    expect(full).not.toContain('export const meta')
  })
})
