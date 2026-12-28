import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { addDays } from 'date-fns'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo } from 'react'

import { HelpLink } from '@/components/help/HelpLink'
import { WeekRecapView } from '@/components/stats/WeekRecapView'
import { UpgradePrompt } from '@/components/subscription/PremiumGate'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/design-system'
import { useSubscriptionSummary } from '@/hooks/useSubscription'
import { parseDateKey, toDateKey } from '@/lib/nutrition/dates'
import {
  FREE_WEEK_RECAP_PAST_WEEKS,
  resolveRecapWeek,
  weekStoryLabel,
} from '@/lib/stats/recap-week'

export const Route = createFileRoute('/app/week-recap')({
  // Date invalide ou future : la semaine en cours s'ouvre (`resolveRecapWeek`).
  validateSearch: (search: Record<string, unknown>): { week?: string } =>
    typeof search.week === 'string' ? { week: search.week } : {},
  component: WeekRecapPage,
})

function WeekRecapPage() {
  const { week: param } = Route.useSearch()
  const navigate = useNavigate()
  const todayKey = toDateKey(new Date())
  const week = useMemo(() => resolveRecapWeek(param, parseDateKey(todayKey)), [param, todayKey])

  function goTo(monday: Date) {
    // `replace` : le bouton retour quitte l'écran au lieu de remonter les semaines.
    void navigate({ to: '/app/week-recap', search: { week: toDateKey(monday) }, replace: true })
  }

  return (
    <div className="space-y-4 pb-8" data-testid="week-recap-page">
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link to="/app/sessions" search={{ tab: 'stats' }}>
          <ArrowLeft className="size-4" aria-hidden />
          Statistiques
        </Link>
      </Button>

      <PageHeader
        title="Ma semaine"
        titleAction={
          <HelpLink audience="athlete" slug="historique-records" label="historique et records" />
        }
      />

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Semaine précédente"
          onClick={() => goTo(week.previousStart)}
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Button>
        <p className="m-0 text-center text-sm font-semibold tabular-nums" aria-live="polite">
          {weekStoryLabel(week)}
          {week.isCurrent ? (
            <span className="block text-xs font-normal text-text2">Semaine en cours</span>
          ) : null}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Semaine suivante"
          disabled={week.isCurrent}
          onClick={() => goTo(addDays(week.start, 7))}
        >
          <ChevronRight className="size-5" aria-hidden />
        </Button>
      </div>

      {week.weeksAgo <= FREE_WEEK_RECAP_PAST_WEEKS ? (
        <WeekRecapView key={week.startKey} week={week} todayKey={todayKey} />
      ) : (
        <PremiumWeekGate>
          <WeekRecapView key={week.startKey} week={week} todayKey={todayKey} />
        </PremiumWeekGate>
      )}
    </div>
  )
}

/** Semaines au-delà de l'offre gratuite : rien n'est lu tant que l'abonnement n'est pas connu. */
function PremiumWeekGate({ children }: { children: React.ReactNode }) {
  const { data: subscription, isPremium, isError, fetchStatus, refetch } = useSubscriptionSummary()

  if (subscription === undefined) {
    return isError || fetchStatus === 'paused' ? (
      <div className="space-y-3 rounded-[20px] bg-surface p-5">
        <FeedbackMessage variant="error">Impossible de vérifier votre abonnement.</FeedbackMessage>
        <Button type="button" variant="soft" size="sm" onClick={() => void refetch()}>
          Réessayer
        </Button>
      </div>
    ) : (
      <div role="status" aria-label="Chargement de la semaine">
        <Skeleton className="h-48 rounded-[20px]" />
      </div>
    )
  }

  if (!isPremium) {
    return (
      <UpgradePrompt
        title="Semaine plus ancienne"
        description="L’offre gratuite couvre la semaine en cours et les 3 précédentes. Premium ouvre toutes vos semaines."
      />
    )
  }

  return children
}
