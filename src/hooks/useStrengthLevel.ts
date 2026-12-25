import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useUserMeasurements } from '@/hooks/useUserMeasurements'
import { useWeightEntries } from '@/hooks/useWeightEntries'
import { LIST_STRENGTH_LEVEL_SETS } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  computeStrengthLevels,
  STRENGTH_EXERCISE_NAMES,
  strengthWindowStart,
  type StrengthLevels,
  type StrengthLine,
} from '@/lib/strength/strength-level'

export type StrengthLevelState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; levels: StrengthLevels }

/** Niveau de force de l'athlète connecté : même calcul pour les stats, l'exercice et l'image. */
export function useStrengthLevel(): StrengthLevelState {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id
  const sets = useQuery({
    // Sous `workouts` : relu après chaque séance terminée, modifiée, supprimée, importée ou synchronisée.
    queryKey: ['workouts', 'mine', 'strength-level', userId],
    enabled: isAuthenticated && Boolean(userId),
    queryFn: async () => {
      const data = await graphqlRequest<{ workout_exercises: StrengthLine[] }>(
        nhost,
        LIST_STRENGTH_LEVEL_SETS,
        {
          userId,
          since: strengthWindowStart(new Date()).toISOString(),
          names: STRENGTH_EXERCISE_NAMES,
        },
      )
      return data.workout_exercises
    },
  })
  const weighIns = useWeightEntries()
  const measurements = useUserMeasurements()

  const lines = sets.data
  const entries = weighIns.data
  // `null` : mesures lues mais jamais renseignées ; `undefined` : pas encore lues.
  const profile = measurements.data

  const levels = useMemo(
    () =>
      lines && entries && profile !== undefined
        ? computeStrengthLevels({
            lines,
            weighIns: entries,
            sex: profile?.sex ?? null,
            age: profile?.age ?? null,
            now: new Date(),
          })
        : null,
    [entries, lines, profile],
  )

  if (levels) {
    return { status: 'ready', levels }
  }

  const queries = [sets, weighIns, measurements]
  // Hors ligne sans cache, React Query met la lecture en pause : ce n'est pas un chargement.
  const blocked = queries.filter((query) => query.isError || query.fetchStatus === 'paused')
  if (blocked.length > 0) {
    return {
      status: 'error',
      retry: () => {
        for (const query of blocked) void query.refetch()
      },
    }
  }
  return { status: 'loading' }
}
