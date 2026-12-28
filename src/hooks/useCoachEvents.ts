import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
  LIST_COACH_RELATION_EVENTS,
  LIST_MY_COACH_EVENTS,
  MARK_COACH_EVENTS_READ,
  MARK_COACH_EVENTS_READ_WHERE,
  summarizeCoachEvents,
  type CoachEvent,
} from '@/lib/coach/coach-events'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Notifications coach non lues (P1-12). Schéma non migré → liste vide. */
export function useCoachEvents() {
  const { nhost, isAuthenticated, user } = useAuth()
  const query = useQuery({
    queryKey: ['coach', 'events', user?.id],
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ coach_events: CoachEvent[] }>(nhost, LIST_MY_COACH_EVENTS)
        return data.coach_events
      } catch {
        return []
      }
    },
    refetchInterval: 60_000,
  })
  const byAthlete = useMemo(() => summarizeCoachEvents(query.data ?? []), [query.data])
  return { ...query, byAthlete }
}

/** Arrivées et départs depuis `since`, déjà lus compris. */
export function useCoachRelationEvents(since: string) {
  const { nhost, isAuthenticated, user } = useAuth()
  return useQuery({
    queryKey: ['coach', 'events', user?.id, 'relations', since],
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: async () => {
      const data = await graphqlRequest<{ coach_events: CoachEvent[] }>(nhost, LIST_COACH_RELATION_EVENTS, { since })
      return data.coach_events
    },
  })
}

/** Marque des notifications précises comme lues, ou toutes avec `'all'`. */
export function useMarkCoachEventIdsRead() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (target: string[] | 'all') => {
      await graphqlRequest(nhost, MARK_COACH_EVENTS_READ_WHERE, {
        where: { read_at: { _is_null: true }, ...(target === 'all' ? {} : { id: { _in: target } }) },
        readAt: new Date().toISOString(),
      })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['coach', 'events', user?.id] }),
  })
}

export function useMarkCoachEventsRead() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (athleteId: string) => {
      await graphqlRequest(nhost, MARK_COACH_EVENTS_READ, {
        athleteId,
        readAt: new Date().toISOString(),
      })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['coach', 'events', user?.id] }),
  })
}
