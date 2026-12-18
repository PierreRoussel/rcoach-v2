import { describe, expect, it } from 'vitest'

import {
  helpArticlePath,
  helpAudienceFromPath,
  helpCrumbs,
  parseHelpArticleMeta,
} from '@/lib/help/help-meta'
import { groupHelpArticlesBySection } from '@/lib/help/help-sections'
import { mdxSlugFromPath } from '@/lib/seo/mdx-content'

const SAMPLE_META = {
  title: 'Inviter un client',
  description: 'Inviter un client par email depuis l’espace coach, renvoyer ou annuler une invitation.',
  updatedAt: '2026-12-17',
  section: 'clients',
  order: 2,
}

describe('parseHelpArticleMeta', () => {
  it('applies defaults for screens, faq and related slugs', () => {
    const parsed = parseHelpArticleMeta(SAMPLE_META, 'coach/test')
    expect(parsed.screens).toEqual([])
    expect(parsed.faq).toEqual([])
    expect(parsed.relatedSlugs).toEqual([])
  })

  it('accepts a HowTo block and app screens', () => {
    const parsed = parseHelpArticleMeta(
      {
        ...SAMPLE_META,
        screens: [{ label: 'Clients', path: '/coach/clients' }],
        howTo: {
          name: 'Inviter',
          steps: [
            { name: 'Ouvrir', text: 'Ouvrez Clients.' },
            { name: 'Inviter', text: 'Saisissez l’email.' },
          ],
        },
      },
      'coach/test',
    )
    expect(parsed.howTo?.steps).toHaveLength(2)
  })

  it('rejects a screen outside the app and a malformed date', () => {
    expect(() =>
      parseHelpArticleMeta(
        { ...SAMPLE_META, screens: [{ label: 'Ailleurs', path: 'https://exemple.fr' }] },
        'coach/bad',
      ),
    ).toThrow(/Invalid help meta for "coach\/bad"/)
    expect(() => parseHelpArticleMeta({ ...SAMPLE_META, updatedAt: '17/12/2026' }, 'coach/bad')).toThrow(
      /updatedAt/,
    )
  })

  it('rejects a description too short for a search snippet', () => {
    expect(() => parseHelpArticleMeta({ ...SAMPLE_META, description: 'Trop court.' }, 'coach/bad')).toThrow(
      /description/,
    )
  })
})

describe('help paths', () => {
  it('derives audience and slug from the content path', () => {
    const path = '../../content/help/coach/inviter-clients.mdx'
    expect(helpAudienceFromPath(path)).toBe('coach')
    expect(mdxSlugFromPath(path)).toBe('inviter-clients')
    expect(helpArticlePath('coach', 'inviter-clients')).toBe('/help/coach/inviter-clients')
    expect(helpAudienceFromPath('../../content/help/athlete/seance-active.mdx')).toBe('athlete')
  })

  it('builds the breadcrumb of each help center', () => {
    expect(helpCrumbs('coach')).toEqual([
      { name: 'Aide', path: '/help' },
      { name: 'Espace coach', path: '/help/coach' },
    ])
    expect(helpCrumbs('athlete').at(-1)).toEqual({ name: 'Application', path: '/help/athlete' })
  })

  it('rejects an unknown audience folder', () => {
    expect(() => helpAudienceFromPath('../../content/help/autre/x.mdx')).toThrow(/Invalid help content path/)
  })
})

describe('groupHelpArticlesBySection', () => {
  it('keeps section order, page order and drops empty sections', () => {
    const groups = groupHelpArticlesBySection([
      { slug: 'b', section: 'suivi' as const },
      { slug: 'a', section: 'demarrer' as const },
      { slug: 'c', section: 'demarrer' as const },
    ])
    expect(groups.map((group) => group.section)).toEqual(['demarrer', 'suivi'])
    expect(groups[0]!.articles.map((article) => article.slug)).toEqual(['a', 'c'])
    expect(groups[0]!.label).toBe('Bien démarrer')
  })
})
