import { useQuery } from '@tanstack/react-query'

import { db } from '@/lib/db/dexie'
import { summarizePendingWorkouts } from '@/lib/graphql/sync-queue'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** RS-P1-03 : séances en attente d'envoi / en échec pour l'utilisateur courant. */
export function usePendingWorkoutSync() {
  const { isAuthenticated, user } = useAuth()
  const userId = user?.id ?? null

  return useQuery({
    queryKey: ['workout-sync-pending', userId],
    enabled: isAuthenticated && Boolean(userId),
    queryFn: async () => summarizePendingWorkouts(await db.syncQueue.toArray(), userId),
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
  })
}
