import { useQuery } from '@tanstack/react-query'

import type { WorkoutSummary } from '@/lib/graphql/operations'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { fetchRecordHistory } from '@/lib/workout/record-history'

/** Historique complet des exercices d'une séance ; `undefined` tant qu'il n'est pas lu ou s'il échoue. */
export function useRecordHistory(workout: WorkoutSummary | null | undefined) {
  const { nhost, user } = useAuth()
  const userId = user?.id
  return useQuery({
    queryKey: ['workouts', workout?.id, 'record-history', userId],
    enabled: Boolean(userId && workout),
    staleTime: 60_000,
    retry: false,
    queryFn: () => fetchRecordHistory(nhost, userId!, workout!),
  }).data
}
