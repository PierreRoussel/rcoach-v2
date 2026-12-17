import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect } from 'react'

import { bindLiveQueryToCache } from '@/lib/db/live-query-cache'

/**
 * Garde à jour la query `queryKey` à partir d'une requête Dexie réactive
 * (`liveQuery`), en remplacement d'un `refetchInterval`.
 * `querier` doit être stable (`useCallback`) : un nouveau querier réabonne.
 */
export function useLiveQueryCache<T>(
  queryKey: QueryKey,
  querier: () => Promise<T>,
  enabled: boolean,
) {
  const queryClient = useQueryClient()
  const keyHash = JSON.stringify(queryKey)

  useEffect(() => {
    if (!enabled) return undefined
    return bindLiveQueryToCache(queryClient, JSON.parse(keyHash) as QueryKey, querier)
  }, [enabled, keyHash, querier, queryClient])
}
