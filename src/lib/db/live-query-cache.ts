import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { liveQuery } from 'dexie'

type LiveObserver<T> = {
  next: (value: T) => void
  error?: (error: unknown) => void
}

export type LiveSubscribable<T> = {
  subscribe: (observer: LiveObserver<T>) => { unsubscribe: () => void }
}

export type CreateLiveQuery = <T>(querier: () => Promise<T>) => LiveSubscribable<T>

/**
 * Pousse dans le cache React Query chaque nouveau résultat d'une requête Dexie
 * observée (`liveQuery`) : la donnée se met à jour quand la table change, sans
 * interrogation périodique. Retourne la fonction de désabonnement.
 */
export function bindLiveQueryToCache<T>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  querier: () => Promise<T>,
  createLiveQuery: CreateLiveQuery = liveQuery,
): () => void {
  const subscription = createLiveQuery(querier).subscribe({
    next: (value) => {
      queryClient.setQueryData(queryKey, value)
    },
    error: () => {
      // Lecture IndexedDB en échec : on garde la dernière valeur connue.
    },
  })

  return () => subscription.unsubscribe()
}
