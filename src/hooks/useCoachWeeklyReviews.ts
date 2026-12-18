import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
  chunkIds,
  groupWeeklyReviewsResponse,
  weeklyReviewsVariables,
  type ClientWeekData,
  type WeeklyReviewClient,
  type WeeklyReviewsResponse,
} from '@/lib/coach/coach-weekly-reviews'
import { dateKey } from '@/lib/coach/client-insights'
import { GET_COACH_WEEKLY_REVIEWS } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'

/**
 * Données des bilans de la semaine (SPEC-COACH-010), par lots de clients : un lot
 * n'est demandé que s'il contient au moins un client affiché. Les lots suivent
 * l'ordre de priorité complet, donc une recherche réutilise les lots déjà chargés.
 */
export function useCoachWeeklyReviews(params: {
  /** Clients actifs, déjà triés par priorité. */
  clients: readonly WeeklyReviewClient[]
  /** Clients affichés (après recherche, filtre et pagination). */
  visibleIds: ReadonlySet<string>
  monday: Date
}) {
  const { nhost, isAuthenticated } = useAuth()
  const { clients, visibleIds, monday } = params
  const weekKey = dateKey(monday)
  const chunks = useMemo(() => {
    const byId = new Map(clients.map((client) => [client.athleteId, client]))
    return chunkIds(clients.map((client) => client.athleteId)).map((ids) =>
      ids.map((id) => byId.get(id)!),
    )
  }, [clients])

  const results = useQueries({
    queries: chunks.map((chunk) => {
      const ids = chunk.map((client) => client.athleteId)
      // Clé indépendante de l'ordre dans le lot ; l'opt-in en fait partie : un partage
      // activé ou retiré recharge le lot.
      const key = chunk
        .map((client) => `${client.athleteId}:${Number(client.access.nutrition)}${Number(client.access.bodyMetrics)}`)
        .sort()
      return {
        queryKey: ['coach', 'weekly-reviews', weekKey, key],
        enabled: isAuthenticated && ids.some((id) => visibleIds.has(id)),
        staleTime: 60_000,
        queryFn: async () =>
          groupWeeklyReviewsResponse(
            await graphqlRequest<WeeklyReviewsResponse>(
              nhost,
              GET_COACH_WEEKLY_REVIEWS,
              weeklyReviewsVariables(monday, chunk),
            ),
          ),
      }
    }),
  })

  // Valeurs stables (cache React Query) : les lignes peuvent mémoïser leur bilan dessus.
  const byAthlete = new Map<string, ClientWeekData>()
  const loadingIds = new Set<string>()
  results.forEach((result, index) => {
    for (const client of chunks[index] ?? []) {
      const data = result.data?.get(client.athleteId)
      if (data) byAthlete.set(client.athleteId, data)
      if (result.isLoading) loadingIds.add(client.athleteId)
    }
  })
  const loadedIds = new Set<string>()
  results.forEach((result, index) => {
    if (result.data) for (const client of chunks[index] ?? []) loadedIds.add(client.athleteId)
  })
  const failed = results.find((result) => result.error)

  return {
    byAthlete,
    loadedIds,
    loadingIds,
    error: failed?.error ?? null,
    refetch: () => {
      for (const result of results) if (result.error) void result.refetch()
    },
  }
}
