import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'

export const CATALOG_LEVEL_LABELS: Record<CatalogSessionLevel, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
}

export const CATALOG_GOAL_LABELS: Record<string, string> = {
  full_body: 'Full body',
  prise_masse: 'Prise de masse',
  seche: 'Sèche',
  force: 'Force',
  cardio: 'Cardio',
  mobilite: 'Mobilité',
  gainage: 'Gainage',
}

export function formatCatalogGoalTags(tags: string[]): string {
  if (tags.length === 0) {
    return ''
  }

  return tags
    .map((tag) => CATALOG_GOAL_LABELS[tag] ?? tag.replaceAll('_', ' '))
  .join(' · ')
}

type CatalogEntryMetaInput = {
  level: string
  durationMinutes?: number | null
  muscleSummary?: string | null
}

/** « Débutant · 45 min · Pectoraux, triceps » — niveau inconnu affiché tel quel. */
export function formatCatalogEntryMeta(entry: CatalogEntryMetaInput): string {
  const levelLabel = CATALOG_LEVEL_LABELS[entry.level as CatalogSessionLevel] ?? entry.level

  return [
    levelLabel,
    entry.durationMinutes ? `${entry.durationMinutes} min` : null,
    entry.muscleSummary,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Libellé de la tuile catalogue : « 12 modèles officiels ». */
export function formatCatalogTemplateCount(count: number): string {
  return `${count} modèle${count > 1 ? 's' : ''} officiel${count > 1 ? 's' : ''}`
}
