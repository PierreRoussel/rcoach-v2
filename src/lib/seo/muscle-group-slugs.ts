import type { MuscleGroup } from '@/lib/workout/exercise-meta'

import { MUSCLE_GROUP_LABELS } from '@/lib/stats/muscle-groups'

/** Muscle group enum → slug segment URL (FR). */
export const MUSCLE_GROUP_TO_SLUG: Record<MuscleGroup, string> = {
  chest: 'pectoraux',
  back: 'dos',
  shoulders: 'epaules',
  biceps: 'biceps',
  triceps: 'triceps',
  legs: 'jambes',
  glutes: 'fessiers',
  abs: 'abdos',
  full_body: 'corps-entier',
  cardio: 'cardio',
}

const SLUG_TO_MUSCLE_GROUP = Object.fromEntries(
  (Object.entries(MUSCLE_GROUP_TO_SLUG) as Array<[MuscleGroup, string]>).map(
    ([group, slug]) => [slug, group],
  ),
) as Record<string, MuscleGroup>

export const CATALOG_MUSCLE_GROUPS: MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'legs',
  'glutes',
  'abs',
  'full_body',
  'cardio',
]

export function muscleGroupSlug(group: MuscleGroup): string {
  return MUSCLE_GROUP_TO_SLUG[group]
}

export function muscleGroupFromSlug(slug: string): MuscleGroup | null {
  return SLUG_TO_MUSCLE_GROUP[slug] ?? null
}

/**
 * Libellé du groupe sur les pages publiques : celui de l'app, accentué
 * (« Épaules » ; le libellé de l'app reste inchangé ici).
 */
const PUBLIC_LABEL_OVERRIDES: Partial<Record<MuscleGroup, string>> = {
  shoulders: 'Épaules',
}

export function publicMuscleGroupLabel(group: MuscleGroup): string {
  return PUBLIC_LABEL_OVERRIDES[group] ?? MUSCLE_GROUP_LABELS[group]
}

export function muscleGroupLabelFromSlug(slug: string): string | null {
  const group = muscleGroupFromSlug(slug)
  if (!group) {
    return null
  }

  return publicMuscleGroupLabel(group)
}

export function listCatalogGroupSlugs(): string[] {
  return CATALOG_MUSCLE_GROUPS.map((group) => muscleGroupSlug(group))
}