import { useQuery } from '@tanstack/react-query'

import { HAS_ANY_MEAL_LOG_ENTRY } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Au moins un aliment journalisé (n'importe quel jour) : requête d'un seul id, à la demande. */
export function useHasLoggedMeal(enabled: boolean) {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: ['nutrition', 'has-any-entry', userId],
    enabled: enabled && isAuthenticated && Boolean(userId),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const data = await graphqlRequest<{ meal_log_entries: Array<{ id: string }> }>(
        nhost,
        HAS_ANY_MEAL_LOG_ENTRY,
        { userId: userId! },
      )
      return data.meal_log_entries.length > 0
    },
  })
}
