export type RoadmapStatus = 'idea' | 'soon' | 'in_progress' | 'shipped'
export type RoadmapCategory = 'musculation' | 'nutrition' | 'coach' | 'suivi' | 'application'

export type RoadmapItem = {
  slug: string
  status: RoadmapStatus
  category: RoadmapCategory
  title: string
  summary: string
  description: readonly string[]
  benefits?: readonly string[]
  /** Version de l'app (cartes En cours et Disponible). */
  version?: string
  /** Période indicative, jamais une date ferme (cartes Bientôt). */
  period?: string
  /** Idée venue d'un utilisateur. */
  community?: boolean
  /** Écran de l'app où essayer la fonctionnalité. */
  tryPath?: string
}

export type RoadmapStats = Record<string, { votes: number; comments: number }>

export const ROADMAP_COLUMNS: ReadonlyArray<{ status: RoadmapStatus; label: string; shortLabel: string }> = [
  { status: 'idea', label: 'Idées à l’étude', shortLabel: 'Idées' },
  { status: 'soon', label: 'Bientôt', shortLabel: 'Bientôt' },
  { status: 'in_progress', label: 'En cours', shortLabel: 'En cours' },
  { status: 'shipped', label: 'Disponible', shortLabel: 'Disponible' },
]

export const ROADMAP_CATEGORIES: ReadonlyArray<{ value: RoadmapCategory; label: string }> = [
  { value: 'musculation', label: 'Musculation' },
  { value: 'nutrition', label: 'Nutrition' },
  { value: 'coach', label: 'Coach' },
  { value: 'suivi', label: 'Suivi et stats' },
  { value: 'application', label: 'Application' },
]

export function categoryLabel(category: RoadmapCategory): string {
  return ROADMAP_CATEGORIES.find((entry) => entry.value === category)?.label ?? category
}

export function statusLabel(status: RoadmapStatus): string {
  return ROADMAP_COLUMNS.find((entry) => entry.status === status)?.label ?? status
}

/** Le j'aime sert à prioriser : inutile sur une fonctionnalité déjà livrée. */
export function canVote(status: RoadmapStatus): boolean {
  return status !== 'shipped'
}

export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export type RoadmapFilter = {
  category?: RoadmapCategory | null
  query?: string
  /** Slugs des cartes aimées par l'utilisateur (filtre « Mes votes »). */
  onlySlugs?: ReadonlySet<string> | null
}

export function filterRoadmapItems(
  items: readonly RoadmapItem[],
  { category, query, onlySlugs }: RoadmapFilter,
): RoadmapItem[] {
  const needle = normalizeSearch(query ?? '')
  return items.filter((item) => {
    if (category && item.category !== category) return false
    if (onlySlugs && !onlySlugs.has(item.slug)) return false
    if (!needle) return true
    return normalizeSearch(`${item.title} ${item.summary}`).includes(needle)
  })
}

/**
 * Cartes d'une colonne : les idées sont triées par j'aime (la communauté priorise),
 * les autres colonnes gardent l'ordre éditorial du fichier de contenu.
 */
export function columnItems(
  items: readonly RoadmapItem[],
  status: RoadmapStatus,
  stats: RoadmapStats,
): RoadmapItem[] {
  const inColumn = items.filter((item) => item.status === status)
  if (status !== 'idea') return inColumn
  return inColumn
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const diff = (stats[b.item.slug]?.votes ?? 0) - (stats[a.item.slug]?.votes ?? 0)
      return diff !== 0 ? diff : a.index - b.index
    })
    .map(({ item }) => item)
}

export function findRoadmapItem(items: readonly RoadmapItem[], slug: string | undefined) {
  if (!slug) return undefined
  return items.find((item) => item.slug === slug)
}

/** Met à jour un compteur de j'aime de façon optimiste. */
export function applyVoteToStats(stats: RoadmapStats, slug: string, liked: boolean): RoadmapStats {
  const current = stats[slug] ?? { votes: 0, comments: 0 }
  return {
    ...stats,
    [slug]: { ...current, votes: Math.max(0, current.votes + (liked ? 1 : -1)) },
  }
}

export type SubmissionKind = 'idea' | 'bug'

export type SubmissionDraft = {
  kind: SubmissionKind
  title: string
  description: string
  expected: string
  category: RoadmapCategory
  screen: string
}

export type SubmissionErrors = Partial<Record<'title' | 'description', string>>

export function validateSubmission(draft: SubmissionDraft): SubmissionErrors {
  const errors: SubmissionErrors = {}
  const title = draft.title.trim()
  if (title.length < 3) {
    errors.title = draft.kind === 'idea' ? 'Décris ton idée en une phrase.' : 'Résume le problème en une phrase.'
  } else if (title.length > 120) {
    errors.title = '120 caractères maximum.'
  }
  if (draft.kind === 'bug' && draft.description.trim().length < 10) {
    errors.description = 'Explique ce qui s’est passé (10 caractères minimum).'
  }
  if (draft.description.length > 2000) {
    errors.description = '2 000 caractères maximum.'
  }
  return errors
}

/**
 * Cartes proches du titre saisi, pour orienter vers un j'aime plutôt qu'un doublon :
 * au moins un mot significatif (4 lettres et plus) en commun.
 */
export function findSimilarItems(
  items: readonly RoadmapItem[],
  title: string,
  limit = 2,
): RoadmapItem[] {
  const words = new Set(
    normalizeSearch(title)
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length >= 4),
  )
  if (words.size === 0) return []
  return items
    .filter((item) => item.status !== 'shipped')
    .map((item) => {
      const haystack = normalizeSearch(`${item.title} ${item.summary}`).split(/[^a-z0-9]+/)
      const score = haystack.filter((word) => words.has(word)).length
      return { item, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item)
}

export const COMMENT_MAX_LENGTH = 1000

export function formatRelativeDate(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const minutes = Math.round((now.getTime() - date.getTime()) / 60000)
  if (minutes < 1) return 'à l’instant'
  if (minutes < 60) return `il y a ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `il y a ${hours} h`
  const days = Math.round(hours / 24)
  if (days === 1) return 'hier'
  if (days < 30) return `il y a ${days} jours`
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}
