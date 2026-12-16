import type { WorkoutRecapExtras } from '@/lib/graphql/operations'
import type { RecapModel } from '@/lib/workout/recap-metrics'

/** Ligne lue par le rôle public via le share_token (pas de session_mode). */
export type SharedWorkoutStoryExtrasRow = {
  id: string
  workout_exercises: WorkoutRecapExtras['workout_exercises']
  heart_rate: WorkoutRecapExtras['heart_rate']
}

export function sharedExtrasToRecapExtras(
  row: SharedWorkoutStoryExtrasRow | null | undefined,
): WorkoutRecapExtras | null {
  if (!row) {
    return null
  }
  return {
    id: row.id,
    session_mode: null,
    workout_exercises: row.workout_exercises ?? [],
    heart_rate: row.heart_rate ?? null,
  }
}

/**
 * Visiteur anonyme : aucun historique lisible → on retire tout ce qui en dépend
 * (records, progressions, comparaison tonnage / 4 semaines) au lieu d'afficher du faux.
 */
export function toPublicRecapModel(model: RecapModel): RecapModel {
  return {
    ...model,
    records: [],
    bestRecord: null,
    recordSteps: [],
    progressions: [],
    tonnageChange: null,
    tonnageHistory: [],
    load: { ...model.load, deltaVsAverage: null },
    effort: model.effort ? { ...model.effort, deltaVsAverage: null } : null,
  }
}
