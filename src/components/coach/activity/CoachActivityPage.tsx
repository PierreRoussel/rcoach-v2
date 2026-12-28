import { CheckCheck, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { CoachActivityList } from '@/components/coach/activity/CoachActivityList'
import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { CoachPostComposer } from '@/components/coach/CoachPostComposer'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { Button } from '@/components/ui/button'
import { ListSkeleton, PageHeader, QueryErrorState } from '@/design-system'
import { useCoachActivity } from '@/hooks/useCoachActivity'
import { useCoachClients } from '@/hooks/useCoach'
import { filterCoachActivity, type ActivityFilter } from '@/lib/coach/coach-activity'
import { describeActionError } from '@/lib/ui/query-error'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 30

const FILTERS: Array<{ id: ActivityFilter; label: string; empty: string }> = [
  { id: 'all', label: 'Tout', empty: 'Rien de neuf sur les 30 derniers jours.' },
  { id: 'done', label: 'Séances faites', empty: 'Aucune séance faite sur les 30 derniers jours.' },
  { id: 'missed', label: 'Séances ratées', empty: 'Aucune séance ratée sur les 30 derniers jours.' },
]

/** Fil d'actualité du coach : ce que font ses clients, et le message qu'il publie dans leur fil Social. */
export function CoachActivityPage() {
  const activity = useCoachActivity()
  const { data: clients } = useCoachClients()
  const [filter, setFilter] = useState<ActivityFilter>('all')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const hasClient = (clients ?? []).some((client) => client.status === 'active')
  const filtered = filterCoachActivity(activity.entries, filter)
  const noClient = !activity.isLoading && !activity.error && !hasClient && activity.entries.length === 0

  async function handleMarkAll() {
    try {
      await activity.markAllRead()
    } catch (error) {
      toast.error(describeActionError(error, 'Impossible de tout marquer comme lu.'))
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-4">
      <CoachPageTitle title="Fil d’actualité" />
      <PageHeader
        title="Fil d’actualité"
        titleAction={<CoachHelpLink slug="messages-athletes" label="le fil d’actualité et les messages" />}
        description="Les séances faites ou ratées de vos clients, et vos messages dans leur fil Social."
      />

      {noClient ? (
        <CoachDeadEnd
          to="/coach/clients"
          title="Aucun client pour l’instant"
          actionLabel="Inviter un client"
          actionIcon={<UserPlus className="size-4" />}
          testId="coach-activity-first-run"
        >
          Dès qu’un client accepte votre invitation, ses séances apparaissent ici et vous pouvez lui écrire.
        </CoachDeadEnd>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          {/* Mobile : le message d'abord, sinon il passerait sous 30 jours de nouvelles. */}
          <div className="lg:order-last">
            {/* Pas avant de connaître les clients : sans client, le message en cours de saisie disparaîtrait. */}
            {hasClient || !activity.isLoading ? <CoachPostComposer /> : null}
          </div>

          <section
            className="space-y-4 rounded-[20px] bg-surface p-4 sm:p-5"
            aria-labelledby="coach-activity-title"
            data-testid="coach-activity"
          >
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
              <h2 id="coach-activity-title" className="text-base font-bold">
                Nouvelles de vos clients
              </h2>
              {activity.unreadCount > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={activity.isMarking}
                  onClick={() => void handleMarkAll()}
                >
                  <CheckCheck className="size-4" aria-hidden />
                  Tout marquer comme lu
                </Button>
              ) : null}
            </div>

            <div role="group" aria-label="Filtrer le fil" className="flex flex-wrap gap-2">
              {FILTERS.map((option) => (
                <Button
                  key={option.id}
                  type="button"
                  variant="soft"
                  size="sm"
                  aria-pressed={filter === option.id}
                  className={cn(filter === option.id && 'ring-2 ring-inset ring-accent-ui')}
                  onClick={() => {
                    setFilter(option.id)
                    setLimit(PAGE_SIZE)
                  }}
                >
                  {option.label}
                </Button>
              ))}
            </div>

            {activity.isLoading ? <ListSkeleton variant="rows" rows={6} label="Chargement du fil" /> : null}
            {activity.error ? (
              <QueryErrorState
                error={activity.error}
                onRetry={activity.refetch}
                fallbackMessage="Impossible de charger le fil d’actualité."
                className="bg-surface2"
              />
            ) : null}
            {!activity.isLoading && !activity.error && filtered.length === 0 ? (
              <p className="text-sm text-text2">{FILTERS.find((option) => option.id === filter)!.empty}</p>
            ) : null}

            <CoachActivityList entries={filtered.slice(0, limit)} onOpen={activity.markEntryRead} />

            {filtered.length > limit ? (
              <Button type="button" variant="tonal" onClick={() => setLimit((value) => value + PAGE_SIZE)}>
                Afficher la suite
              </Button>
            ) : null}
          </section>
        </div>
      )}
    </div>
  )
}
