import type { NhostClient } from '@nhost/nhost-js'

import { LIST_EXERCISE_RECORD_HISTORY, type WorkoutSummary } from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'

/** Au-delà, mieux vaut afficher le récap avec les séances en cache que faire attendre. */
const TIMEOUT_MS = 5_000

/** Toutes les séances antérieures contenant les exercices de celle-ci (records sur l'historique complet). */
export async function fetchRecordHistory(
  nhost: NhostClient,
  userId: string,
  workout: Pick<WorkoutSummary, 'started_at' | 'workout_exercises'>,
): Promise<WorkoutSummary[]> {
  const exerciseIds = [
    ...new Set(workout.workout_exercises.flatMap(({ exercise }) => exercise?.id ?? [])),
  ]
  if (exerciseIds.length === 0) return []
  const data = await graphqlRequestWithLineEquipmentFallback<{ workouts: WorkoutSummary[] }>(
    nhost,
    LIST_EXERCISE_RECORD_HISTORY,
    { userId, exerciseIds, before: workout.started_at },
    { signal: AbortSignal.timeout(TIMEOUT_MS) },
  )
  return data.workouts
}
