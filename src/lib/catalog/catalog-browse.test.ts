import { describe, expect, it } from 'vitest'

import {
  EMPTY_CATALOG_FILTERS,
  activeCatalogCollections,
  pickCatalogStackEntries,
  buildCatalogRails,
  catalogCoverEntry,
  catalogGradient,
  collectionTemplates,
  countActiveCatalogFacets,
  durationBucketOf,
  filterCatalogTemplates,
  isCatalogEntryNew,
  normalizeCatalogSearch,
  shouldFlagNewCatalogEntries,
} from '@/lib/catalog/catalog-browse'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import type { CatalogCollectionRow } from '@/lib/graphql/operations'

function entry(overrides: Partial<CatalogSessionTemplateView>): CatalogSessionTemplateView {
  return {
    slug: 'x',
    title: 'X',
    description: '',
    level: 'debutant',
    durationMinutes: 30,
    goalTags: [],
    muscleSummary: 'Jambes',
    source: 'remote',
    categorySlug: null,
    tagline: null,
    equipment: [],
    focusArea: null,
    coverFileId: null,
    isFeatured: false,
    isPremium: false,
    publishedAt: null,
    exerciseCount: 0,
    exerciseNames: [],
    coverExercises: [],
    ...overrides,
  }
}

const tabata = entry({
  slug: 'tabata',
  title: 'Tabata cardio 20',
  categorySlug: 'hiit',
  durationMinutes: 20,
  level: 'intermediaire',
  equipment: ['aucun'],
  focusArea: 'full_body',
  exerciseNames: ['Burpees', 'Squats sautés'],
  publishedAt: '2026-12-10T00:00:00Z',
})
const push = entry({
  slug: 'push',
  title: 'Push pecs épaules',
  categorySlug: 'musculation',
  durationMinutes: 55,
  equipment: ['barre', 'halteres'],
  focusArea: 'haut',
  exerciseNames: ['Développé couché'],
  isFeatured: true,
  publishedAt: '2026-11-01T00:00:00Z',
})
const gainage = entry({
  slug: 'gainage',
  title: 'Gainage express',
  categorySlug: 'poids-du-corps',
  durationMinutes: 15,
  equipment: ['aucun'],
  focusArea: 'gainage',
  isFeatured: true,
})
const all = [tabata, push, gainage]

describe('filterCatalogTemplates', () => {
  it('cherche sans accents dans le titre, les exercices et la catégorie', () => {
    const categories = [{ slug: 'hiit', title_fr: 'HIIT' }]
    expect(filterCatalogTemplates(all, { ...EMPTY_CATALOG_FILTERS, query: 'developpe' })).toEqual([push])
    expect(filterCatalogTemplates(all, { ...EMPTY_CATALOG_FILTERS, query: 'SAUTES burp' })).toEqual([tabata])
    expect(filterCatalogTemplates(all, { ...EMPTY_CATALOG_FILTERS, query: 'hiit' }, categories)).toEqual([tabata])
  })

  it('combine catégorie, durée, niveau, matériel et zone', () => {
    expect(filterCatalogTemplates(all, { ...EMPTY_CATALOG_FILTERS, category: 'musculation' })).toEqual([push])
    expect(filterCatalogTemplates(all, { ...EMPTY_CATALOG_FILTERS, durations: ['lt20', '20-40'] })).toEqual([
      tabata,
      gainage,
    ])
    expect(
      filterCatalogTemplates(all, {
        ...EMPTY_CATALOG_FILTERS,
        equipment: ['aucun'],
        levels: ['debutant'],
      }),
    ).toEqual([gainage])
    expect(filterCatalogTemplates(all, { ...EMPTY_CATALOG_FILTERS, focus: ['haut'] })).toEqual([push])
  })

  it('compte les facettes actives', () => {
    expect(countActiveCatalogFacets({ ...EMPTY_CATALOG_FILTERS, levels: ['avance'], focus: ['bas', 'haut'] })).toBe(3)
  })
})

describe('durationBucketOf', () => {
  it('range les durées', () => {
    expect(durationBucketOf(null)).toBeNull()
    expect(durationBucketOf(19)).toBe('lt20')
    expect(durationBucketOf(40)).toBe('20-40')
    expect(durationBucketOf(60)).toBe('40-60')
    expect(durationBucketOf(75)).toBe('gt60')
  })
})

describe('collections', () => {
  const collection: CatalogCollectionRow = {
    slug: 'brule',
    title_fr: 'Brûle en 20 minutes',
    subtitle_fr: null,
    kicker_fr: null,
    cta_label_fr: null,
    color: '#a34b26',
    banner_file_id: null,
    starts_at: '2026-12-01T00:00:00Z',
    ends_at: '2027-01-01T00:00:00Z',
    is_published: true,
    sort_order: 0,
    items: [
      { template_slug: 'gainage', sort_order: 2 },
      { template_slug: 'tabata', sort_order: 1 },
      { template_slug: 'supprime', sort_order: 3 },
    ],
  }

  it('respecte la fenêtre de diffusion et ignore les collections vides', () => {
    expect(activeCatalogCollections([collection], all, new Date('2026-12-16'))).toHaveLength(1)
    expect(activeCatalogCollections([collection], all, new Date('2027-01-02'))).toHaveLength(0)
    expect(activeCatalogCollections([collection], [push], new Date('2026-12-16'))).toHaveLength(0)
  })

  it('ordonne les séances et ignore les séances dépubliées', () => {
    expect(collectionTemplates(collection, all).map((item) => item.slug)).toEqual(['tabata', 'gainage'])
  })
})

describe('buildCatalogRails', () => {
  it('construit les rails et masque ceux trop courts', () => {
    const rails = buildCatalogRails(all, { favoriteSlugs: ['push'] })
    expect(rails.map((rail) => rail.id)).toEqual(['favorites', 'featured', 'beginner', 'new', 'no-equipment'])
    expect(rails.find((rail) => rail.id === 'new')?.entries.map((item) => item.slug)).toEqual(['tabata', 'push'])
    expect(buildCatalogRails([tabata]).length).toBe(0)
  })
})

describe('divers', () => {
  it('normalise la recherche', () => {
    expect(normalizeCatalogSearch('  Épaules & Dos ')).toBe('epaules dos')
  })

  it('badge Nouveau 21 jours', () => {
    expect(isCatalogEntryNew(tabata, new Date('2026-12-16'))).toBe(true)
    expect(isCatalogEntryNew(push, new Date('2026-12-16'))).toBe(false)
  })

  it('dégradé avec couleur de secours', () => {
    expect(catalogGradient('#000000')).toContain('#000000')
    expect(catalogGradient('nope')).toContain('#397059')
  })
})

describe('muscleShares', () => {
  it('trie par sollicitation', async () => {
    const { muscleShares } = await import('@/lib/catalog/catalog-browse')
    expect(muscleShares(['legs', 'legs', 'core', 'legs'], (g) => g ?? '?')).toEqual([
      { label: 'legs', percent: 75 },
      { label: 'core', percent: 25 },
    ])
  })
})

describe('pickCatalogStackEntries', () => {
  const e = (slug: string, categorySlug: string | null, isFeatured = false) => ({ slug, categorySlug, isFeatured })

  it('met la une en premier puis varie les catégories', () => {
    const entries = [e('a', 'hiit'), e('b', 'hiit'), e('c', 'muscu'), e('d', 'pdc', true)]
    expect(pickCatalogStackEntries(entries).map((x) => x.slug)).toEqual(['d', 'a', 'c'])
  })

  it('complète avec la même catégorie si besoin', () => {
    const entries = [e('a', 'hiit'), e('b', 'hiit')]
    expect(pickCatalogStackEntries(entries).map((x) => x.slug)).toEqual(['a', 'b'])
  })
})

describe('mise en avant', () => {
  const now = new Date('2026-12-27T12:00:00Z')

  it('ne montre « Nouveau » que si les séances récentes sont minoritaires', () => {
    const recent = entry({ slug: 'a', publishedAt: '2026-12-26T00:00:00Z' })
    const old = entry({ slug: 'b', publishedAt: '2026-01-01T00:00:00Z' })
    expect(shouldFlagNewCatalogEntries([recent, recent, old], now)).toBe(false)
    expect(shouldFlagNewCatalogEntries([recent, old, old], now)).toBe(true)
  })

  it('illustre une collection avec la séance à la une, sinon la première', () => {
    const first = entry({ slug: 'a' })
    const featured = entry({ slug: 'b', isFeatured: true })
    expect(catalogCoverEntry([first, featured])?.slug).toBe('b')
    expect(catalogCoverEntry([first])?.slug).toBe('a')
    expect(catalogCoverEntry([])).toBeUndefined()
  })

  it('ouvre le rail débutant sur des séances pas encore vues', () => {
    const entries = ['a', 'b', 'c', 'd', 'e'].map((slug, index) => entry({ slug, isFeatured: index < 3 }))
    const beginner = buildCatalogRails(entries).find((rail) => rail.id === 'beginner')
    expect(beginner?.entries.map((item) => item.slug)).toEqual(['d', 'e', 'a', 'b', 'c'])
  })
})
