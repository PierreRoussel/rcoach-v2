import type { Exercise } from '@/lib/graphql/operations'
import { canonicalizeExerciseName } from '@/lib/workout/exercise-canonical-name'
import { resolveEquipmentOptions } from '@/lib/workout/exercise-instance-key'
import type { Equipment } from '@/lib/workout/exercise-meta'
import type { ExerciseKind } from '@/lib/workout/progressive-overload'

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barre',
  dumbbell: 'Haltères',
  cable: 'Poulie',
  machine: 'Machine',
  bodyweight: 'Poids du corps',
  kettlebell: 'Kettlebell',
  band: 'Élastique',
  other: 'Autre',
  ez_bar: 'Barre EZ',
  smith_machine: 'Barre guidée',
  trap_bar: 'Trap bar',
}

export const TRACKING_KIND_LABELS: Record<ExerciseKind, string> = {
  weighted: 'Charge + répétitions',
  bodyweight: 'Répétitions au poids du corps',
  timed: 'Durée (isométrique)',
  loaded_timed: 'Charge + durée',
  cardio: 'Cardio',
  band: 'Élastique / résistance',
}

export function formatEquipmentLabel(equipment: string | null | undefined): string | null {
  if (!equipment?.trim()) {
    return null
  }

  const normalized = equipment.toLowerCase() as Equipment
  if (normalized in EQUIPMENT_LABELS) {
    return EQUIPMENT_LABELS[normalized]
  }

  return equipment
}

export function formatEquipmentOptionsSubtitle(
  exercise: Pick<Exercise, 'equipment' | 'equipment_options'>,
): string {
  const labels = resolveEquipmentOptions(exercise)
    .map((key) => formatEquipmentLabel(key))
    .filter((label): label is string => Boolean(label))
  return labels.join(' · ') || formatEquipmentLabel(exercise.equipment) || '—'
}

export type ExerciseInstanceLabelOptions = {
  /** Vrai seulement si ≥ 2 lignes de la vue partagent cet exerciseId. */
  disambiguate: boolean
}

/**
 * Libellé d'une ligne : « Squat · Haltères » uniquement en cas d'ambiguïté dans la vue.
 * Le nom passe alors par le canonicaliseur (pas de « Dumbbell Squat · Haltères »).
 */
export function formatExerciseInstanceLabel(
  name: string,
  equipment: string | null | undefined,
  { disambiguate }: ExerciseInstanceLabelOptions,
): string {
  if (!disambiguate) {
    return name
  }
  const equipmentLabel = formatEquipmentLabel(equipment)
  if (!equipmentLabel) {
    return name
  }
  const canonical = canonicalizeExerciseName(name)
  const base = canonical.protected ? name : canonical.name || name
  return `${base} · ${equipmentLabel}`
}

/** exerciseIds présents au moins deux fois dans la vue. */
export function ambiguousExerciseIds(
  lines: ReadonlyArray<{ exerciseId?: string | null; exercise_id?: string | null }>,
): Set<string> {
  const counts = new Map<string, number>()
  for (const line of lines) {
    const id = line.exerciseId ?? line.exercise_id
    if (id) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }
  return new Set([...counts].filter(([, count]) => count >= 2).map(([id]) => id))
}
