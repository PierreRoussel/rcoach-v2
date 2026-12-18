import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'

import { useLiveQueryCache } from '@/hooks/useLiveQueryCache'
import { summarizeNutritionSync } from '@/lib/graphql/nutrition-sync-queue'
import { useAuth } from '@/lib/nhost/AuthProvider'

export function usePendingNutritionSyncSummary() {
  const { isAuthenticated, user } = useAuth()
  const userId = user?.id ?? null
  const queryKey = ['nutrition-sync-pending', userId]
  const enabled = isAuthenticated && Boolean(userId)
  const querier = useCallback(() => summarizeNutritionSync(userId), [userId])

  // Mise à jour réactive à chaque écriture dans la file (plus d'interrogation toutes les 5 s).
  useLiveQueryCache(queryKey, querier, enabled)

  return useQuery({
    queryKey,
    enabled,
    queryFn: querier,
    refetchOnWindowFocus: true,
  })
}
