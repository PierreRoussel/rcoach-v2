import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'

import { useLiveQueryCache } from '@/hooks/useLiveQueryCache'
import { db } from '@/lib/db/dexie'
import { summarizePendingWorkouts } from '@/lib/graphql/sync-queue'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Lit uniquement les séances de la file, via l'index `type`. */
export async function readPendingWorkoutSync(userId: string | null) {
  const workouts = await db.syncQueue.where('type').equals('insert_workout').toArray()
  return summarizePendingWorkouts(workouts, userId)
}

/** RS-P1-03 : séances en attente d'envoi / en échec pour l'utilisateur courant. */
export function usePendingWorkoutSync() {
  const { isAuthenticated, user } = useAuth()
  const userId = user?.id ?? null
  const queryKey = ['workout-sync-pending', userId]
  const enabled = isAuthenticated && Boolean(userId)
  const querier = useCallback(() => readPendingWorkoutSync(userId), [userId])

  // Mise à jour réactive à chaque écriture dans la file (plus d'interrogation toutes les 5 s).
  useLiveQueryCache(queryKey, querier, enabled)

  return useQuery({
    queryKey,
    enabled,
    queryFn: querier,
    refetchOnWindowFocus: true,
  })
}
