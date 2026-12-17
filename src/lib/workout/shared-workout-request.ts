import {
  GET_SHARED_WORKOUT,
  GET_SHARED_WORKOUT_BY_TOKEN,
  GET_SHARED_WORKOUT_STORY_EXTRAS,
  type SharedWorkoutDetail,
} from '@/lib/graphql/operations'
import { publicGraphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { publicGraphqlRequest } from '@/lib/graphql/public-request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import type { SharedWorkoutStoryExtrasRow } from '@/lib/workout/shared-recap'

/** Séance partagée telle que renvoyée par `get_shared_workout` (détail + FC + horodatages). */
export type SharedWorkoutPayload = SharedWorkoutDetail & {
  heart_rate?: SharedWorkoutStoryExtrasRow['heart_rate']
}

type JsonbResult = { value: unknown } | Array<{ value: unknown }> | null

function parsePayload(result: JsonbResult): SharedWorkoutPayload | null {
  const row = Array.isArray(result) ? result[0] : result
  const value = row?.value
  if (!value || typeof value !== 'object' || typeof (value as { id?: unknown }).id !== 'string') {
    return null
  }
  return value as SharedWorkoutPayload
}

/**
 * Lit une séance partagée par son jeton, sans pouvoir lister les autres (audit sécurité H2).
 * `null` si le jeton est inconnu ou le partage désactivé. Repli sur l'ancienne requête
 * tant que la fonction n'est pas déployée.
 */
export async function fetchSharedWorkout(shareToken: string): Promise<SharedWorkoutPayload | null> {
  try {
    const data = await publicGraphqlRequest<{ get_shared_workout: JsonbResult }>(
      GET_SHARED_WORKOUT,
      { token: shareToken },
    )
    return parsePayload(data.get_shared_workout)
  } catch (error) {
    if (!isGraphqlMissingFieldError(error, 'get_shared_workout')) {
      throw error
    }
  }

  const data = await publicGraphqlRequestWithLineEquipmentFallback<{
    workouts: SharedWorkoutDetail[]
  }>(GET_SHARED_WORKOUT_BY_TOKEN, { token: shareToken })
  return data.workouts[0] ?? null
}

/** Horodatages des séries + FC d'une séance partagée (story), même source que le détail. */
export async function fetchSharedWorkoutExtrasRow(
  shareToken: string,
): Promise<SharedWorkoutStoryExtrasRow | null> {
  try {
    const data = await publicGraphqlRequest<{ get_shared_workout: JsonbResult }>(
      GET_SHARED_WORKOUT,
      { token: shareToken },
    )
    const payload = parsePayload(data.get_shared_workout)
    if (!payload) return null
    return {
      id: payload.id,
      workout_exercises: (payload.workout_exercises ??
        []) as unknown as SharedWorkoutStoryExtrasRow['workout_exercises'],
      heart_rate: payload.heart_rate ?? null,
    }
  } catch (error) {
    if (!isGraphqlMissingFieldError(error, 'get_shared_workout')) {
      throw error
    }
  }

  const data = await publicGraphqlRequest<{ workouts: SharedWorkoutStoryExtrasRow[] }>(
    GET_SHARED_WORKOUT_STORY_EXTRAS,
    { token: shareToken },
  )
  return data.workouts[0] ?? null
}
