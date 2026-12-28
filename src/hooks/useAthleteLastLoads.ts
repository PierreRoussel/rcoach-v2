import { useQuery } from '@tanstack/react-query'

import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { LIST_ATHLETE_LAST_LOADS } from '@/lib/graphql/operations'
import { useAuth } from '@/lib/nhost/AuthProvider'
import type { PlannedLine } from '@/lib/schedule/planned-loads'
import { lastLoadsForLine, type LastLoads, type LastLoadsRow } from '@/lib/workout/last-loads'

/**
 * Dernières charges réalisées par un client sur ces exercices. Simple repère pour prescrire :
 * sans client, sans historique ou en erreur, l'éditeur reste utilisable sans lui.
 */
export function useAthleteLastLoads(
  athleteId: string | null | undefined,
  lines: PlannedLine[],
): (line: PlannedLine) => LastLoads | null {
  const { nhost, isAuthenticated } = useAuth()
  const exerciseIds = [...new Set(lines.map((line) => line.exerciseId))].sort()
  const { data } = useQuery({
    queryKey: ['coach', 'last-loads', athleteId, exerciseIds],
    enabled: isAuthenticated && Boolean(athleteId) && exerciseIds.length > 0,
    queryFn: async () => {
      const response = await graphqlRequestWithLineEquipmentFallback<{ workout_exercises: LastLoadsRow[] }>(
        nhost,
        LIST_ATHLETE_LAST_LOADS,
        { athleteId, exerciseIds },
      )
      return response.workout_exercises
    },
  })
  return (line) => lastLoadsForLine(data ?? [], line)
}
