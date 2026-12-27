import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'
import type { CatalogCategoryRow, CatalogCollectionRow } from '@/lib/graphql/operations'

export const CATALOG_EQUIPMENT_LABELS: Record<string, string> = {
  aucun: 'Aucun matériel',
  halteres: 'Haltères',
  kettlebell: 'Kettlebell',
  barre: 'Barre / rack',
  machines: 'Machines',
  elastiques: 'Élastiques',
  traction: 'Barre de traction',
  salle: 'Salle complète',
}

export const CATALOG_FOCUS_LABELS: Record<string, string> = {
  haut: 'Haut du corps',
  bas: 'Bas du corps',
  full_body: 'Full body',
  gainage: 'Gainage',
}

export type CatalogDurationBucket = 'lt20' | '20-40' | '40-60' | 'gt60'

export const CATALOG_DURATION_LABELS: Record<CatalogDurationBucket, string> = {
  lt20: '< 20 min',
  '20-40': '20–40 min',
  '40-60': '40–60 min',
  gt60: '60 min +',
}

export type CatalogFilters = {
  query: string
  category: string | null
  durations: CatalogDurationBucket[]
  levels: CatalogSessionLevel[]
  equipment: string[]
  focus: string[]
}

export const EMPTY_CATALOG_FILTERS: CatalogFilters = {
  query: '',
  category: null,
  durations: [],
  levels: [],
  equipment: [],
  focus: [],
}

/** Nombre de facettes actives dans la feuille « Filtres » (hors recherche et catégorie). */
export function countActiveCatalogFacets(filters: CatalogFilters): number {
  return (
    filters.durations.length +
    filters.levels.length +
    filters.equipment.length +
    filters.focus.length
  )
}

export function hasActiveCatalogFilters(filters: CatalogFilters): boolean {
  return Boolean(filters.query.trim() || filters.category) || countActiveCatalogFacets(filters) > 0
}

export function toggleValue<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value]
}

export function normalizeCatalogSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function durationBucketOf(minutes: number | null): CatalogDurationBucket | null {
  if (minutes == null) {
    return null
  }
  if (minutes < 20) return 'lt20'
  if (minutes <= 40) return '20-40'
  if (minutes <= 60) return '40-60'
  return 'gt60'
}

function searchHaystack(entry: CatalogSessionTemplateView, categoryTitle: string | null): string {
  return normalizeCatalogSearch(
    [
      entry.title,
      entry.tagline,
      entry.description,
      entry.muscleSummary,
      categoryTitle,
      ...entry.exerciseNames,
      ...entry.equipment.map((value) => CATALOG_EQUIPMENT_LABELS[value] ?? value),
    ]
      .filter(Boolean)
      .join(' '),
  )
}

/** Recherche (tous les mots, accents ignorés) + facettes (OU dans une facette, ET entre facettes). */
export function filterCatalogTemplates(
  entries: CatalogSessionTemplateView[],
  filters: CatalogFilters,
  categories: Pick<CatalogCategoryRow, 'slug' | 'title_fr'>[] = [],
): CatalogSessionTemplateView[] {
  const words = normalizeCatalogSearch(filters.query).split(' ').filter(Boolean)
  const categoryTitles = new Map(categories.map((category) => [category.slug, category.title_fr]))

  return entries.filter((entry) => {
    if (filters.category && entry.categorySlug !== filters.category) {
      return false
    }
    if (filters.levels.length > 0 && !filters.levels.includes(entry.level as CatalogSessionLevel)) {
      return false
    }
    if (filters.durations.length > 0) {
      const bucket = durationBucketOf(entry.durationMinutes)
      if (!bucket || !filters.durations.includes(bucket)) {
        return false
      }
    }
    if (
      filters.equipment.length > 0 &&
      !filters.equipment.some((value) =>
        value === 'aucun' ? entry.equipment.length === 0 || entry.equipment.includes('aucun') : entry.equipment.includes(value),
      )
    ) {
      return false
    }
    if (filters.focus.length > 0 && (!entry.focusArea || !filters.focus.includes(entry.focusArea))) {
      return false
    }
    if (words.length > 0) {
      const haystack = searchHaystack(entry, categoryTitles.get(entry.categorySlug ?? '') ?? null)
      return words.every((word) => haystack.includes(word))
    }
    return true
  })
}

/** Collections publiées dans leur fenêtre de diffusion et non vides. */
export function activeCatalogCollections(
  collections: CatalogCollectionRow[],
  entries: Pick<CatalogSessionTemplateView, 'slug'>[],
  now: Date = new Date(),
): CatalogCollectionRow[] {
  const published = new Set(entries.map((entry) => entry.slug))
  const time = now.getTime()

  return collections.filter((collection) => {
    if (!collection.is_published) return false
    if (collection.starts_at && new Date(collection.starts_at).getTime() > time) return false
    if (collection.ends_at && new Date(collection.ends_at).getTime() <= time) return false
    return collection.items.some((item) => published.has(item.template_slug))
  })
}

export function collectionTemplates(
  collection: CatalogCollectionRow,
  entries: CatalogSessionTemplateView[],
): CatalogSessionTemplateView[] {
  const bySlug = new Map(entries.map((entry) => [entry.slug, entry]))
  return [...collection.items]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item) => bySlug.get(item.template_slug))
    .filter((entry): entry is CatalogSessionTemplateView => Boolean(entry))
}

export type CatalogRail = {
  id: 'featured' | 'beginner' | 'new' | 'no-equipment' | 'favorites'
  title: string
  entries: CatalogSessionTemplateView[]
}

const RAIL_SIZE = 10
/** Cartes vues avant de faire défiler un rail. */
const RAIL_VISIBLE = 3
const MIN_RAIL_SIZE = 2

/** Rails éditoriaux de l'accueil ; un rail de moins de 2 séances est masqué. */
export function buildCatalogRails(
  entries: CatalogSessionTemplateView[],
  options: { favoriteSlugs?: string[] } = {},
): CatalogRail[] {
  const favorites = new Set(options.favoriteSlugs ?? [])
  const newest = [...entries]
    .filter((entry) => entry.publishedAt)
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))

  const rails: CatalogRail[] = [
    { id: 'favorites', title: 'Mes favoris', entries: entries.filter((entry) => favorites.has(entry.slug)) },
    { id: 'featured', title: 'À la une', entries: entries.filter((entry) => entry.isFeatured) },
    { id: 'beginner', title: 'Pour bien démarrer', entries: entries.filter((entry) => entry.level === 'debutant') },
    { id: 'new', title: 'Nouveautés', entries: newest },
    {
      id: 'no-equipment',
      title: 'Sans matériel',
      entries: entries.filter((entry) => entry.equipment.includes('aucun')),
    },
  ]

  // Sans cela, les rails non datés commenceraient tous par les mêmes cartes.
  const visible = new Set<string>()
  const varied = rails.map((rail) => {
    const reorderable = rail.id === 'beginner' || rail.id === 'no-equipment'
    const ordered = reorderable
      ? [
          ...rail.entries.filter((entry) => !visible.has(entry.slug)),
          ...rail.entries.filter((entry) => visible.has(entry.slug)),
        ]
      : rail.entries
    for (const entry of ordered.slice(0, RAIL_VISIBLE)) visible.add(entry.slug)
    return { ...rail, entries: ordered }
  })

  return varied
    .map((rail) => ({ ...rail, entries: rail.entries.slice(0, RAIL_SIZE) }))
    .filter((rail) => rail.entries.length >= (rail.id === 'favorites' ? 1 : MIN_RAIL_SIZE))
}

/** « Nouveau » pendant 21 jours après la première publication. */
export function isCatalogEntryNew(entry: Pick<CatalogSessionTemplateView, 'publishedAt'>, now = new Date()) {
  if (!entry.publishedAt) return false
  const age = now.getTime() - new Date(entry.publishedAt).getTime()
  return age >= 0 && age < 21 * 24 * 60 * 60 * 1000
}

/**
 * Badge « Nouveau » utile seulement s'il distingue une minorité de séances :
 * au lancement d'un lot entier, il s'afficherait partout.
 */
export function shouldFlagNewCatalogEntries(
  entries: Pick<CatalogSessionTemplateView, 'publishedAt'>[],
  now = new Date(),
): boolean {
  return entries.filter((entry) => isCatalogEntryNew(entry, now)).length * 2 <= entries.length
}

export function countTemplatesByCategory(entries: CatalogSessionTemplateView[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    if (entry.categorySlug) {
      counts.set(entry.categorySlug, (counts.get(entry.categorySlug) ?? 0) + 1)
    }
  }
  return counts
}

export function formatSessionCount(count: number): string {
  return `${count} séance${count > 1 ? 's' : ''}`
}

/** Séance qui illustre une catégorie ou une collection : à la une d'abord, sinon la première. */
export function catalogCoverEntry<T extends Pick<CatalogSessionTemplateView, 'isFeatured'>>(entries: T[]): T | undefined {
  return entries.find((entry) => entry.isFeatured) ?? entries[0]
}

/** Dégradé de secours (et overlay de lisibilité) dérivé de la couleur de catégorie. */
export function catalogGradient(color: string | null | undefined): string {
  const base = color && /^#[0-9a-f]{6}$/i.test(color) ? color : '#397059'
  return `linear-gradient(135deg, ${shade(base, -0.25)} 0%, ${base} 55%, ${shade(base, 0.25)} 100%)`
}

function shade(hex: string, amount: number): string {
  const value = Number.parseInt(hex.slice(1), 16)
  const channels = [value >> 16, (value >> 8) & 0xff, value & 0xff].map((channel) => {
    const target = amount < 0 ? 0 : 255
    return Math.round(channel + (target - channel) * Math.abs(amount))
  })
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

/** Part de chaque groupe musculaire (en % des exercices), du plus sollicité au moins sollicité. */
export function muscleShares(
  groups: Array<string | null | undefined>,
  labelOf: (group: string | null | undefined) => string,
  limit = 4,
): Array<{ label: string; percent: number }> {
  const counts = new Map<string, number>()
  for (const group of groups) {
    const label = labelOf(group)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  const total = groups.length || 1
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
    .slice(0, limit)
    .map(([label, count]) => ({ label, percent: Math.round((count / total) * 100) }))
}

/**
 * Séances montrées dans la pile de la tuile Catalogue : à la une d'abord,
 * puis une par catégorie pour varier les couleurs, complétées dans l'ordre.
 */
export function pickCatalogStackEntries<T extends Pick<CatalogSessionTemplateView, 'slug' | 'categorySlug' | 'isFeatured'>>(
  entries: T[],
  limit = 3,
): T[] {
  const ordered = [...entries.filter((e) => e.isFeatured), ...entries.filter((e) => !e.isFeatured)]
  const picked: T[] = []
  const seen = new Set<string | null>()
  for (const entry of ordered) {
    if (picked.length >= limit) break
    if (seen.has(entry.categorySlug)) continue
    seen.add(entry.categorySlug)
    picked.push(entry)
  }
  for (const entry of ordered) {
    if (picked.length >= limit) break
    if (!picked.includes(entry)) picked.push(entry)
  }
  return picked
}
