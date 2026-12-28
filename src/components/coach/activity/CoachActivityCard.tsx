import { Link } from '@tanstack/react-router'

import { CoachActivityList } from '@/components/coach/activity/CoachActivityList'
import { Button } from '@/components/ui/button'
import { useCoachActivity } from '@/hooks/useCoachActivity'

const DASHBOARD_ENTRIES = 6

/** Tableau de bord : les dernières nouvelles, avec accès au fil complet. */
export function CoachActivityCard() {
  const { entries, isLoading, markEntryRead } = useCoachActivity()
  return (
    <section
      className="space-y-3 rounded-[20px] bg-surface p-5"
      aria-labelledby="coach-activity-card-title"
      data-testid="coach-activity-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="coach-activity-card-title" className="text-base font-bold">
          Dernières nouvelles
        </h2>
        <Button variant="soft" size="sm" asChild>
          <Link to="/coach/activity">Voir tout</Link>
        </Button>
      </div>
      {!isLoading && entries.length === 0 ? (
        <p className="text-sm text-text2">Rien de neuf sur les 30 derniers jours.</p>
      ) : null}
      <CoachActivityList entries={entries.slice(0, DASHBOARD_ENTRIES)} onOpen={markEntryRead} />
    </section>
  )
}
