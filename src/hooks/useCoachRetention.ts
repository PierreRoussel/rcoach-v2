import { useQuery } from '@tanstack/react-query'
import { startOfMonth, subMonths } from 'date-fns'
import { useMemo } from 'react'

import { useCoachClients } from '@/hooks/useCoach'
import { getClientLabel } from '@/lib/coach/client-dashboard'
import {
  buildCoachRetention,
  RETENTION_MONTHS,
  RETENTION_WORKOUT_LIMIT,
  type RetentionProgram,
  type RetentionWorkout,
} from '@/lib/coach/coach-retention'
import { GET_COACH_RETENTION } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'

type RetentionResponse = {
  workouts: RetentionWorkout[]
  programs: RetentionProgram[]
}

/**
 * SPEC-COACH-015 — rétention du portefeuille (page Statistiques).
 * Relations : requête existante `useCoachClients` (cache partagé).
 * Séances et programmes : une requête bornée, clients actifs seulement
 * (les séances d'un client archivé ne sont plus lisibles par le coach).
 */
export function useCoachRetention() {
  const { nhost, isAuthenticated, user } = useAuth()
  const selfId = user?.id ?? null
  const clientsQuery = useCoachClients()
  const athleteIds = useMemo(
    () =>
      (clientsQuery.data ?? [])
        .filter((client) => client.status === 'active' && client.athlete_id && client.athlete_id !== selfId)
        .map((client) => client.athlete_id!)
        .sort(),
    [clientsQuery.data, selfId],
  )

  const activityQuery = useQuery({
    queryKey: ['coach', 'retention', athleteIds],
    enabled: isAuthenticated && athleteIds.length > 0,
    queryFn: () =>
      graphqlRequest<RetentionResponse>(nhost, GET_COACH_RETENTION, {
        athleteIds,
        workoutsSince: subMonths(startOfMonth(new Date()), RETENTION_MONTHS - 1).toISOString(),
        limit: RETENTION_WORKOUT_LIMIT,
      }),
  })

  const retention = useMemo(
    () =>
      buildCoachRetention({
        relations: (clientsQuery.data ?? []).map((client) => ({ ...client, label: getClientLabel(client) })),
        workouts: activityQuery.data?.workouts ?? [],
        programs: activityQuery.data?.programs ?? [],
        selfId,
      }),
    [clientsQuery.data, activityQuery.data, selfId],
  )

  return {
    retention,
    /** Plafond atteint : chiffres d'activité possiblement incomplets. */
    truncated: (activityQuery.data?.workouts.length ?? 0) >= RETENTION_WORKOUT_LIMIT,
    isLoading: clientsQuery.isLoading || (athleteIds.length > 0 && activityQuery.isLoading),
    error: clientsQuery.error ?? activityQuery.error ?? null,
    refetch: () => {
      void clientsQuery.refetch()
      void activityQuery.refetch()
    },
  }
}
