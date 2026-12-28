import { useQuery, useQueryClient } from '@tanstack/react-query'
import { startOfDay, subDays } from 'date-fns'
import { useMemo, useState } from 'react'

import { useCoachPortfolio } from '@/hooks/useCoachClientInsights'
import {
  useCoachEvents,
  useCoachRelationEvents,
  useMarkCoachEventIdsRead,
} from '@/hooks/useCoachEvents'
import { clientFullName } from '@/lib/coach/client-identity'
import { getClientLabel } from '@/lib/coach/client-dashboard'
import { ACTIVITY_WINDOW_DAYS, buildCoachActivity } from '@/lib/coach/coach-activity'
import type { CoachEvent } from '@/lib/coach/coach-events'
import { useAuth } from '@/lib/nhost/AuthProvider'

const seenStorageKey = (userId: string) => `rcoach:coach-activity-seen:${userId}`
const NO_EVENTS: CoachEvent[] = []

function readSeenAt(userId: string): string | null {
  try {
    return localStorage.getItem(seenStorageKey(userId))
  } catch {
    return null
  }
}

/** Dernier « Tout marquer comme lu » sur cet appareil, partagé entre la page et les pastilles. */
function useActivitySeenAt() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  const queryKey = ['coach', 'activity-seen', userId]
  const { data } = useQuery({
    queryKey,
    enabled: Boolean(userId),
    staleTime: Infinity,
    queryFn: () => readSeenAt(userId!),
  })

  function markSeen() {
    if (!userId) return
    const now = new Date().toISOString()
    try {
      localStorage.setItem(seenStorageKey(userId), now)
    } catch {
      // Stockage indisponible : lu pour la session en cours seulement.
    }
    queryClient.setQueryData(queryKey, now)
  }

  return { seenAt: data ?? null, markSeen }
}

/** Fil d'actualité du coach : portefeuille (séances, programmes) + notifications en base. */
export function useCoachActivity() {
  const portfolio = useCoachPortfolio()
  const { clients, workouts, programs, selfId } = portfolio
  const { data: unreadEvents = NO_EVENTS } = useCoachEvents()
  const [since] = useState(() => startOfDay(subDays(new Date(), ACTIVITY_WINDOW_DAYS)).toISOString())
  const { data: relationEvents = NO_EVENTS } = useCoachRelationEvents(since)
  const { seenAt, markSeen } = useActivitySeenAt()
  const markRead = useMarkCoachEventIdsRead()

  const entries = useMemo(
    () => {
      // Pas de fil partiel (ni de pastille qui change) pendant le chargement.
      if (portfolio.isLoading) return []
      return buildCoachActivity({
        // Relation active en dernier : elle prime sur une ancienne relation archivée du même athlète.
        clients: clients
          .filter((client) => client.athlete_id && client.athlete_id !== selfId)
          .sort((a, b) => Number(a.status === 'active') - Number(b.status === 'active'))
          .map((client) => ({
            athleteId: client.athlete_id!,
            name: clientFullName(client, getClientLabel(client)),
            active: client.status === 'active',
            since: client.created_at,
          })),
        workouts,
        programs,
        events: [...relationEvents, ...unreadEvents],
        seenAt,
      })
    },
    [portfolio.isLoading, clients, workouts, programs, selfId, relationEvents, unreadEvents, seenAt],
  )

  return {
    entries,
    unreadCount: entries.filter((entry) => entry.unread).length,
    isLoading: portfolio.isLoading,
    error: portfolio.error,
    refetch: portfolio.refetch,
    markEntryRead: (eventIds: string[]) => {
      if (eventIds.length > 0) markRead.mutate(eventIds)
    },
    markAllRead: async () => {
      await markRead.mutateAsync('all')
      markSeen()
    },
    isMarking: markRead.isPending,
  }
}
