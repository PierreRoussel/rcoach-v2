import { useMemo } from 'react'

import { useAllExercises } from '@/hooks/useExercises'
import { useMyWorkouts } from '@/hooks/useWorkouts'
import { buildRecentExerciseInstances } from '@/lib/workout/recent-exercise-instances'

/** Récents par instance (équipement réellement utilisé). */
export function useRecentExercises(limit = 20, options?: { enabled?: boolean }) {
  const enabled = options?.enabled ?? true
  const query = useMyWorkouts({ enabled })
  const { data: catalog = [] } = useAllExercises({ enabled })

  const data = useMemo(
    () => buildRecentExerciseInstances(query.data ?? [], catalog, limit),
    [query.data, catalog, limit],
  )

  return {
    ...query,
    data,
  }
}
