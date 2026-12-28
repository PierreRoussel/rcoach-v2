import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Activity, AlertTriangle, Eye, LayoutDashboard, PenLine, UserPlus, Users } from 'lucide-react'

import { CoachActivityCard } from '@/components/coach/activity/CoachActivityCard'
import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachClientPortfolio } from '@/components/coach/insights/CoachClientPortfolio'
import { CoachWatchlist } from '@/components/coach/insights/CoachWatchlist'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { CoachPageSkeleton } from '@/components/coach/CoachPageSkeleton'
import { CoachSharingNoticeBanner } from '@/components/coach/CoachSharingNoticeBanner'
import {
  CoachNextStepsCard,
  CoachProfileBanner,
} from '@/components/coach-onboarding/CoachDashboardOnboarding'
import { TodayClassCards } from '@/components/group-class/coach/TodayClassCards'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PageHeader, StatCard } from '@/design-system'
import { useCoachPortfolio } from '@/hooks/useCoachClientInsights'
import { useTodayClasses } from '@/hooks/useTodayClasses'
import { useMyProfile } from '@/hooks/useProfile'
import { RISK_LABELS, type RiskLevel } from '@/lib/coach/client-insights'
import { summarizePortfolio } from '@/lib/coach/client-portfolio'
import {
  coachPortfolioState,
  dashboardFirstRunCopy,
  isFirstRunState,
} from '@/lib/coach/coach-first-run'
import { isAdminProfile } from '@/lib/profile/roles'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/coach/')({
  component: CoachHomePage,
})

function CoachHomePage() {
  const { data: profile } = useMyProfile()
  const isAdmin = isAdminProfile(profile)
  const { rows, pendingCount, watchlist, refetch, isLoading, error } = useCoachPortfolio()
  const summary = summarizePortfolio(rows)
  const todayClasses = useTodayClasses()
  const [filter, setFilter] = useState<RiskLevel | null>(null)
  const toggle = (level: RiskLevel | null) => setFilter((current) => (current === level ? null : level))
  const visibleRows = filter ? rows.filter((row) => !row.isSelf && row.risk.level === filter) : rows
  const portfolioState = coachPortfolioState({
    loading: isLoading,
    error,
    activeClients: summary.total,
    pendingInvites: pendingCount,
  })
  // Sans client actif : ni chiffres à zéro, ni message sans destinataire, ni activité vide.
  const firstRun = isFirstRunState(portfolioState)
  const firstRunCopy = firstRun ? dashboardFirstRunCopy(portfolioState, pendingCount) : null
  const scrollToActivity = () =>
    document.getElementById('coach-activity-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4">
      <CoachPageTitle title={'Tableau de bord'} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          eyebrow="Coach"
          title="Tableau de bord"
          titleAction={<CoachHelpLink slug="tableau-de-bord" label="lire le tableau de bord" />}
          description="Vos clients classés par risque de décrochage : ceux qui ont besoin de vous en premier."
        />
        <div className="flex shrink-0 flex-wrap gap-2">
          {isAdmin ? (
            <Button variant="tonal" className="rounded-full" asChild>
              <Link to="/coach/admin">
                <LayoutDashboard className="mr-2 size-4" />
                Tableau de bord admin
              </Link>
            </Button>
          ) : null}
          {firstRun ? null : (
            <Button variant="tonal" className="rounded-full" asChild>
              <Link to="/coach/activity">
                <PenLine className="size-4" aria-hidden />
                Écrire à mes clients
              </Link>
            </Button>
          )}
          <Button variant={todayClasses.length > 0 ? 'tonal' : 'pill'} asChild>
            <Link to="/coach/clients">Gérer les clients</Link>
          </Button>
        </div>
      </div>

      <TodayClassCards sessions={todayClasses} />
      <CoachProfileBanner />
      <CoachSharingNoticeBanner />

      {!error ? (
        <CoachNextStepsCard invited={summary.total + pendingCount > 0} loading={isLoading} />
      ) : null}

      {isLoading ? <CoachPageSkeleton variant="dashboard" /> : null}

      <div className={isLoading || firstRun ? 'hidden' : 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4'}>
        <StatCard icon={<Users className="size-4" />} label="Clients actifs" value={String(summary.total)} tone="primary" onClick={() => setFilter(null)} active={filter === null} />
        <StatCard
          icon={<AlertTriangle className="size-4" />}
          label="Décrochent"
          value={String(summary.risk)}
          tone="purple"
          onClick={() => toggle('risk')}
          active={filter === 'risk'}
        />
        <StatCard icon={<Eye className="size-4" />} label="À surveiller" value={String(summary.watch)} tone="accent" onClick={() => toggle('watch')} active={filter === 'watch'} />
        <StatCard
          icon={<Activity className="size-4" />}
          label="Séances 7 jours"
          value={String(summary.sessionsLast7Days)}
          tone="secondary"
          onClick={scrollToActivity}
        />
      </div>

      {!firstRun ? (
        <CoachWatchlist items={watchlist} isLoading={isLoading} error={error} onRetry={refetch} />
      ) : null}

      {firstRunCopy ? (
        <CoachDeadEnd
          to="/coach/clients"
          title={firstRunCopy.title}
          actionLabel={firstRunCopy.actionLabel}
          actionIcon={
            portfolioState === 'pending' ? <Users className="size-4" /> : <UserPlus className="size-4" />
          }
          help={{ slug: 'inviter-clients', label: 'inviter et gérer ses clients' }}
          testId="coach-dashboard-first-run"
        >
          {firstRunCopy.body}
        </CoachDeadEnd>
      ) : null}

      {pendingCount > 0 && !firstRun ? (
        <Card className="rounded-[20px] border-0">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold">
                {pendingCount} invitation{pendingCount > 1 ? 's' : ''} en attente
              </h2>
              <p className="text-sm text-text2">Relancez vos clients pour suivre leur activité.</p>
            </div>
            <Button variant="tonal" asChild>
              <Link to="/coach/clients">Voir les invitations</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <section className="rcp rcp-coach" aria-labelledby="portfolio-title" hidden={isLoading}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
          <h2 id="portfolio-title" className="text-base font-bold">
            {filter ? `Clients : ${RISK_LABELS[filter].toLowerCase()}` : 'Mes clients'}
          </h2>
          {filter ? (
            <button type="button" className="rcp-tl underline" onClick={() => setFilter(null)}>
              Voir tous les clients ({summary.total})
            </button>
          ) : null}
          <span className="rcp-tl">Score de décrochage sur 14 jours · ouvrez une ligne pour voir la fiche</span>
        </div>
        {error ? (
          <p className="pb-2 text-sm text-destructive">
            {describeActionError(error, 'Erreur de chargement')}
          </p>
        ) : null}
        {!isLoading && filter && visibleRows.length === 0 ? (
          <p className="rcp-tl pb-2">Aucun client dans cette catégorie.</p>
        ) : null}
        {!isLoading && (!filter || visibleRows.length > 0) ? <CoachClientPortfolio rows={visibleRows} /> : null}
      </section>

      {firstRun ? null : (
        <div id="coach-activity-card" className="scroll-mt-4">
          <CoachActivityCard />
        </div>
      )}
    </div>
  )
}
