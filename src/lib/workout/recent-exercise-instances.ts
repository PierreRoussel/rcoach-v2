import type { Exercise, WorkoutSummary } from '@/lib/graphql/operations'
import {
  exerciseInstanceKey,
  normalizeInstanceEquipment,
} from '@/lib/workout/exercise-instance-key'

/**
 * Exercices récents par instance (mouvement × équipement réellement utilisé).
 * Les métadonnées (`equipment_options`, `tracking_mode`, `is_public`) viennent du catalogue.
 */
export function buildRecentExerciseInstances(
  workouts: readonly WorkoutSummary[],
  catalog: readonly Exercise[],
  limit = 20,
): Exercise[] {
  const catalogById = new Map(catalog.map((exercise) => [exercise.id, exercise]))
  const seen = new Set<string>()
  const recents: Exercise[] = []

  const sorted = [...workouts].sort(
    (left, right) =>
      new Date(right.started_at).getTime() - new Date(left.started_at).getTime(),
  )

  for (const workout of sorted) {
    for (const entry of workout.workout_exercises) {
      const exercise = entry.exercise
      if (!exercise) {
        continue
      }

      const equipment = normalizeInstanceEquipment(entry.equipment ?? exercise.equipment)
      const key = exerciseInstanceKey(exercise.id, equipment)
      if (seen.has(key)) {
        continue
      }
      seen.add(key)

      const fromCatalog = catalogById.get(exercise.id)
      recents.push({
        ...(fromCatalog ?? {}),
        id: exercise.id,
        name: fromCatalog?.name ?? exercise.name,
        name_fr: fromCatalog?.name_fr ?? exercise.name_fr ?? null,
        muscle_group: fromCatalog?.muscle_group ?? exercise.muscle_group,
        equipment,
        equipment_options: fromCatalog?.equipment_options ?? null,
        tracking_mode: fromCatalog?.tracking_mode ?? null,
        is_public: fromCatalog?.is_public ?? false,
      })

      if (recents.length >= limit) {
        return recents
      }
    }
  }

  return recents
}
