import { describe, expect, it } from 'vitest'

import { ROADMAP_ITEMS } from '@/content/roadmap/items'

import {
  applyVoteToStats,
  canVote,
  columnItems,
  filterRoadmapItems,
  findSimilarItems,
  formatRelativeDate,
  validateSubmission,
  type RoadmapItem,
} from './roadmap'

const items: RoadmapItem[] = [
  { slug: 'a', status: 'idea', category: 'nutrition', title: 'Recettes partagées', summary: 'Partager un repas', description: [] },
  { slug: 'b', status: 'idea', category: 'coach', title: 'Facturation', summary: 'Payer chaque mois', description: [] },
  { slug: 'c', status: 'shipped', category: 'musculation', title: 'Catalogue de séances', summary: 'Modèles', description: [] },
]

describe('contenu de la roadmap', () => {
  it('a des slugs uniques et valides pour la base', () => {
    const slugs = ROADMAP_ITEMS.map((item) => item.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9-]{1,80}$/)
  })

  it('remplit les quatre colonnes, avec une version pour livré et en cours', () => {
    for (const status of ['idea', 'soon', 'in_progress', 'shipped'] as const) {
      expect(ROADMAP_ITEMS.some((item) => item.status === status)).toBe(true)
    }
    for (const item of ROADMAP_ITEMS.filter((entry) => entry.status === 'shipped' || entry.status === 'in_progress')) {
      expect(item.version).toBeTruthy()
    }
  })
})

describe('filterRoadmapItems', () => {
  it('filtre par catégorie, recherche sans accents et mes votes', () => {
    expect(filterRoadmapItems(items, { category: 'coach' }).map((i) => i.slug)).toEqual(['b'])
    expect(filterRoadmapItems(items, { query: 'SEANCES' }).map((i) => i.slug)).toEqual(['c'])
    expect(filterRoadmapItems(items, { onlySlugs: new Set(['a']) }).map((i) => i.slug)).toEqual(['a'])
  })
})

describe('columnItems', () => {
  it('trie les idées par j’aime et garde l’ordre ailleurs', () => {
    expect(columnItems(items, 'idea', { b: { votes: 5, comments: 0 } }).map((i) => i.slug)).toEqual(['b', 'a'])
    expect(columnItems(items, 'idea', {}).map((i) => i.slug)).toEqual(['a', 'b'])
    expect(columnItems(items, 'shipped', {}).map((i) => i.slug)).toEqual(['c'])
  })
})

describe('votes', () => {
  it('interdit le vote sur une fonctionnalité livrée', () => {
    expect(canVote('shipped')).toBe(false)
    expect(canVote('soon')).toBe(true)
  })

  it('met à jour le compteur sans passer sous zéro', () => {
    expect(applyVoteToStats({}, 'a', true).a.votes).toBe(1)
    expect(applyVoteToStats({}, 'a', false).a.votes).toBe(0)
  })
})

describe('validateSubmission', () => {
  const base = { kind: 'idea' as const, title: 'Mode sombre', description: '', expected: '', category: 'application' as const, screen: '' }

  it('accepte une idée avec un titre', () => {
    expect(validateSubmission(base)).toEqual({})
  })

  it('exige un titre et, pour un bug, une description', () => {
    expect(validateSubmission({ ...base, title: ' a ' }).title).toBeTruthy()
    expect(validateSubmission({ ...base, kind: 'bug', description: 'court' }).description).toBeTruthy()
  })
})

describe('findSimilarItems', () => {
  it('propose une carte proche sauf si elle est déjà livrée', () => {
    expect(findSimilarItems(items, 'partager mes recettes').map((i) => i.slug)).toEqual(['a'])
    expect(findSimilarItems(items, 'catalogue séances')).toEqual([])
    expect(findSimilarItems(items, 'de la')).toEqual([])
  })
})

describe('formatRelativeDate', () => {
  it('affiche une durée lisible', () => {
    const now = new Date('2026-12-19T12:00:00Z')
    expect(formatRelativeDate('2026-12-19T11:30:00Z', now)).toBe('il y a 30 min')
    expect(formatRelativeDate('2026-12-19T09:00:00Z', now)).toBe('il y a 3 h')
    expect(formatRelativeDate('2026-12-18T10:00:00Z', now)).toBe('hier')
  })
})
