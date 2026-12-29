import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
  LIST_PREVIOUS_ACTIVITIES,
  LIST_WORKOUT_ACTIVITIES,
  PROBE_WORKOUT_ACTIVITIES,
} from '@/lib/activity/operations'
import type { WorkoutActivity } from '@/lib/activity/types'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'

const AVAILABLE_KEY = 'rcoach:activities-available'

function readKnownAvailable(): boolean {
  try {
    return localStorage.getItem(AVAILABLE_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Le site peut être en ligne avant la migration : sans la table, le suivi des autres sports reste
 * caché. Une fois vue, elle est acquise (hors ligne compris) et n'est plus demandée.
 */
export function useActivitiesAvailable(): boolean {
  const { nhost, isAuthenticated } = useAuth()
  const known = readKnownAvailable()
  const { data } = useQuery({
    queryKey: ['activities', 'available'],
    enabled: isAuthenticated && !known,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      try {
        await graphqlRequest(nhost, PROBE_WORKOUT_ACTIVITIES)
      } catch (error) {
        if (isGraphqlMissingFieldError(error, 'workout_activities')) return false
        throw error
      }
      try {
        localStorage.setItem(AVAILABLE_KEY, '1')
      } catch {
        // Stockage indisponible : la question sera reposée à la prochaine ouverture.
      }
      return true
    },
  })
  return known || data === true
}

/** Activités des séances affichées, rangées par séance (les séances de musculation n'en ont pas). */
export function useWorkoutActivities(workoutIds: readonly string[]) {
  const { nhost, isAuthenticated } = useAuth()
  const query = useQuery({
    // Rangé sous « workouts » : une séance enregistrée ou supprimée rafraîchit aussi son activité.
    queryKey: ['workouts', 'activities', workoutIds],
    enabled: isAuthenticated && workoutIds.length > 0,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ workout_activities: WorkoutActivity[] }>(
          nhost,
          LIST_WORKOUT_ACTIVITIES,
          { workoutIds },
        )
        return data.workout_activities
      } catch (error) {
        if (isGraphqlMissingFieldError(error, 'workout_activities')) return []
        throw error
      }
    },
  })
  const byWorkout = useMemo(
    () => new Map((query.data ?? []).map((activity) => [activity.workout_id, activity])),
    [query.data],
  )
  return { byWorkout, isLoading: query.isLoading }
}

const PREVIOUS_LIMIT = 20

/** Séances précédentes du même sport, pour comparer (la plus récente d'abord). */
export function usePreviousActivities(activity: WorkoutActivity, startedAt: string) {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id
  // Le nom ne distingue que les sports hors liste : celui d'un sport de la liste peut changer.
  const label = activity.sport_key === 'other' ? (activity.sport_label ?? '') : null
  return useQuery({
    queryKey: ['workouts', 'activities', 'previous', userId, activity.sport_key, label, startedAt],
    enabled: isAuthenticated && Boolean(userId),
    queryFn: async () => {
      const data = await graphqlRequest<{ workout_activities: WorkoutActivity[] }>(
        nhost,
        LIST_PREVIOUS_ACTIVITIES,
        { userId, sportKey: activity.sport_key, label: label === null ? {} : { _eq: label }, before: startedAt, limit: PREVIOUS_LIMIT },
      )
      return data.workout_activities
    },
  })
}
