import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'

import { useLiveQueryCache } from '@/hooks/useLiveQueryCache'
import { db } from '@/lib/db/dexie'
import { useAuth } from '@/lib/nhost/AuthProvider'

export const NUTRITION_QUEUE_TYPES = [
  'insert_meal_entry',
  'update_meal_entry',
  'delete_meal_entry',
  'upsert_food',
] as const

/** Compte via l'index `type` de la file (pas de lecture complète de la table). */
export function countPendingNutritionSync() {
  return db.syncQueue.where('type').anyOf([...NUTRITION_QUEUE_TYPES]).count()
}

export function usePendingNutritionSyncCount() {
  const { isAuthenticated, user } = useAuth()
  const queryKey = ['nutrition-sync-pending', user?.id]
  const enabled = isAuthenticated && Boolean(user?.id)
  const querier = useCallback(() => countPendingNutritionSync(), [])

  // Mise à jour réactive à chaque écriture dans la file (plus d'interrogation toutes les 5 s).
  useLiveQueryCache(queryKey, querier, enabled)

  return useQuery({
    queryKey,
    enabled,
    queryFn: querier,
    refetchOnWindowFocus: true,
  })
}
