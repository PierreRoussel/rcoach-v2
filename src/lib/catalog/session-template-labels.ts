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
}

export function formatCatalogGoalTags(tags: string[]): string {
  if (tags.length === 0) {
    return ''
  }

  return tags
    .map((tag) => CATALOG_GOAL_LABELS[tag] ?? tag.replaceAll('_', ' '))
  .join(' · ')
}