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
import { WATCHLIST_THRESHOLDS } from '@/lib/coach/coach-watchlist'
import { RETENTION_MILESTONES, RETENTION_MONTHS } from '@/lib/coach/coach-retention'
import { WEEKLY_REVIEWS_HISTORY_WEEKS, WEEKLY_REVIEWS_PAGE_SIZE } from '@/lib/coach/coach-weekly-reviews'
import {
  INCOMPLETE_DAY_MIN_KCAL,
  TDEE_MIN_LOGGED_DAYS,
  TDEE_MIN_WEIGH_INS,
  TDEE_MIN_WEIGH_SPAN_DAYS,
  TDEE_WINDOW_DAYS,
} from '@/lib/nutrition/adaptive-tdee'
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

/** Les guides coach citent les seuils réels du code : un seuil modifié oblige à mettre l'aide à jour. */
describe('coach help documents the coach features with their real thresholds', () => {
  const coach = (slug: string) => ALL_SOURCES.find((s) => s.audience === 'coach' && s.slug === slug)!.raw

  it('Qui a besoin de vous (tableau de bord)', () => {
    const raw = coach('tableau-de-bord')
    expect(raw).toContain('## Qui a besoin de vous')
    expect(raw).toContain(`Aucune séance depuis ${WATCHLIST_THRESHOLDS.inactiveDays} jours`)
    expect(raw).toContain(`À partir de ${WATCHLIST_THRESHOLDS.inactiveHighDays} jours, la ligne passe en **Prioritaire**`)
    expect(raw).toContain(`À partir de ${WATCHLIST_THRESHOLDS.missedHighCount} séances manquées`)
    expect(raw).toContain(`depuis plus de ${WATCHLIST_THRESHOLDS.pendingInviteDays} jours`)
    expect(raw).toContain(`suivi depuis moins de ${WATCHLIST_THRESHOLDS.newClientGraceDays} jours`)
    expect(raw).toContain(`les ${WATCHLIST_THRESHOLDS.frequencyBaselineWeeks} semaines précédentes`)
    for (const label of ['**Prioritaire**', '**À voir**', '**À relancer**']) expect(raw).toContain(label)
  })

  it('Bilan de la semaine (fiche client)', () => {
    const raw = coach('fiche-client')
    expect(raw).toContain('## Le bilan de la semaine')
    expect(raw).toContain('**Copier le bilan**')
    expect(raw).toContain('séries d’échauffement ne comptent ni dans le volume ni dans les records')
    expect(raw).toContain('Ce client ne fait plus partie de vos athlètes')
  })

  it('Bilans de la semaine (vue multi-clients)', () => {
    const raw = coach('bilans-semaine')
    expect(raw).toContain('## À voir en priorité')
    expect(raw).toContain(`les ${WEEKLY_REVIEWS_HISTORY_WEEKS} semaines précédentes`)
    expect(raw).toContain(`par groupes de ${WEEKLY_REVIEWS_PAGE_SIZE}`)
    expect(raw).toContain(`**Afficher ${WEEKLY_REVIEWS_PAGE_SIZE} clients de plus**`)
    for (const label of ['**Copier le bilan**', '**Envoyer par email**', '**Prioritaire**', '**À voir**']) {
      expect(raw).toContain(label)
    }
  })

  it('Rétention (statistiques)', () => {
    const raw = coach('statistiques')
    expect(raw).toContain('### Rétention')
    expect(raw).toContain(`les ${RETENTION_MONTHS} derniers mois`)
    const [first, second, last] = RETENTION_MILESTONES
    expect(raw).toContain(`**Rétention à ${last} jours**`)
    expect(raw).toContain(`taux à ${first} et ${second} jours`)
    expect(raw).toContain('**Pas encore de recul**')
  })

  it('Maintien calorique estimé (TDEE adaptatif de la fiche client)', () => {
    const raw = coach('maintien-calorique')
    expect(raw).toContain(`**${TDEE_WINDOW_DAYS} derniers jours**`)
    expect(raw).toContain(`au moins **${TDEE_MIN_LOGGED_DAYS} jours**`)
    expect(raw).toContain(`au moins **${TDEE_MIN_WEIGH_INS} fois**`)
    expect(raw).toContain(`sur au moins **${TDEE_MIN_WEIGH_SPAN_DAYS} jours**`)
    expect(raw).toContain(`sous ${INCOMPLETE_DAY_MIN_KCAL} kcal`)
    for (const label of ['**Fiable**', '**Indicative**', '**Peu fiable**']) expect(raw).toContain(label)
    expect(coach('fiche-client')).toContain('(/help/coach/maintien-calorique)')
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
