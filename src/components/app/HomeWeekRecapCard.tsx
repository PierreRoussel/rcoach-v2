import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { WEEK_RECAP_ACTIVITY } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { weekStoryLabel } from '@/lib/stats/recap-week'
import { markWeekRecapSeen, resolveWeekRecapCard } from '@/lib/stats/week-recap-card'

/**
 * Accueil, du lundi au mercredi : récap de la semaine dernière, s'il y a eu une séance ou un repas.
 * Les autres jours, ou une fois ouverte ou fermée, la carte ne lance aucune requête.
 */
export function HomeWeekRecapCard() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id
  const [closedWeek, setClosedWeek] = useState<string | null>(null)
  const candidate = userId ? resolveWeekRecapCard(new Date(), userId) : null
  const week = candidate?.startKey === closedWeek ? null : candidate

  const { data: hasActivity } = useQuery({
    queryKey: ['workouts', 'week-recap-activity', userId, week?.startKey],
    enabled: isAuthenticated && week != null,
    queryFn: async () => {
      const data = await graphqlRequest<{ workouts: unknown[]; meal_log_entries: unknown[] }>(
        nhost,
        WEEK_RECAP_ACTIVITY,
        {
          userId,
          start: week!.start.toISOString(),
          end: week!.end.toISOString(),
          from: week!.dayKeys[0],
          to: week!.dayKeys[6],
        },
      )
      return data.workouts.length > 0 || data.meal_log_entries.length > 0
    },
  })

  // Chargement, hors ligne ou erreur : rien, l'accueil n'a pas à en parler.
  if (!week || !userId || !hasActivity) return null

  const markSeen = () => markWeekRecapSeen(week, userId)

  return (
    <section
      className="flex items-center gap-2 rounded-[20px] bg-surface py-4 pr-3 pl-5"
      aria-labelledby="home-week-recap-title"
      data-testid="home-week-recap"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 id="home-week-recap-title" className="m-0 text-base font-bold">
          Votre semaine est prête
        </h2>
        <p className="m-0 text-sm leading-[1.45] text-text2">{weekStoryLabel(week)}</p>
      </div>
      <Button variant="define" asChild>
        <Link to="/app/week-recap" search={{ week: week.startKey }} onClick={markSeen}>
          Voir
          <span className="sr-only"> ma semaine</span>
        </Link>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-11 shrink-0 bg-transparent"
        aria-label="Fermer"
        onClick={() => {
          markSeen()
          setClosedWeek(week.startKey)
        }}
      >
        <X className="size-4" aria-hidden />
      </Button>
    </section>
  )
}
