import { getExerciseBodyIntensities } from '@/lib/stats/exercise-body-intensities'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import type { MuscleGroup } from '@/lib/workout/exercise-meta'

export type TemplateExerciseForMuscles = {
  muscleGroup?: string | null
  sets: Array<{ setType?: string | null }>
}

export type TemplateMuscleShare = {
  muscleGroup: MuscleGroup
  label: string
  exercises: number
  workingSets: number
  /** Part des séries de travail du modèle (0–1). */
  share: number
}

/** Séries hors échauffement ; un exercice sans série compte pour 1 (EMOM, ligne vide). */
function workingSetCount(exercise: TemplateExerciseForMuscles): number {
  const count = exercise.sets.filter((set) => set.setType !== 'warmup').length
  return count > 0 ? count : 1
}

/**
 * Intensités du schéma corporel pour un modèle (avant exécution) :
 * pondérées par le nombre de séries de travail, normalisées sur le muscle le plus sollicité.
 */
export function computeTemplateBodyIntensities(
  exercises: TemplateExerciseForMuscles[],
): Record<string, number> {
  const merged: Record<string, number> = { ...getExerciseBodyIntensities('cardio') }
  for (const key of Object.keys(merged)) {
    merged[key] = 0
  }

  for (const exercise of exercises) {
    const weight = workingSetCount(exercise)
    const partial = getExerciseBodyIntensities(exercise.muscleGroup)
    for (const key of Object.keys(merged)) {
      merged[key] += (partial[key] ?? 0) * weight
    }
  }

  const max = Math.max(...Object.values(merged), 0)
  if (max <= 0) {
    return merged
  }

  return Object.fromEntries(Object.entries(merged).map(([key, value]) => [key, value / max]))
}

/** Répartition des séries par groupe musculaire, du plus au moins sollicité. */
export function summarizeTemplateMuscles(
  exercises: TemplateExerciseForMuscles[],
): TemplateMuscleShare[] {
  const byGroup = new Map<MuscleGroup, { exercises: number; workingSets: number }>()
  let total = 0

  for (const exercise of exercises) {
    const group = normalizeMuscleGroup(exercise.muscleGroup)
    const sets = workingSetCount(exercise)
    const current = byGroup.get(group) ?? { exercises: 0, workingSets: 0 }
    byGroup.set(group, {
      exercises: current.exercises + 1,
      workingSets: current.workingSets + sets,
    })
    total += sets
  }

  return [...byGroup.entries()]
    .map(([muscleGroup, value]) => ({
      muscleGroup,
      label: MUSCLE_GROUP_LABELS[muscleGroup],
      ...value,
      share: total > 0 ? value.workingSets / total : 0,
    }))
    .sort((a, b) => b.workingSets - a.workingSets || a.label.localeCompare(b.label, 'fr'))
}
