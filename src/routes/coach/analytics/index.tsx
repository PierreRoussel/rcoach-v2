import { createFileRoute, Link } from '@tanstack/react-router'
import { Activity, Dumbbell, UserPlus, Users } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachRecentSessions } from '@/components/coach/CoachRecentSessions'
import { CoachRetentionSection } from '@/components/coach/insights/CoachRetentionSection'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { useIsMobile } from '@/components/ui/use-mobile'
import { ChartFigure, PageHeader, Pill, StatCard } from '@/design-system'
import {
  computeWeeklyVolumeByClient,
  useClientsLastWorkout,
  useClientWorkouts,
  useCoachClients,
} from '@/hooks/useCoach'
import {
  analyticsFirstRunCopy,
  coachPortfolioState,
  isFirstRunState,
} from '@/lib/coach/coach-first-run'
import { CLIENT_INACTIVITY_DAYS, clientsNeedingAttention } from '@/lib/coach/client-attention'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { summarizeDistribution } from '@/lib/ui/chart-summary'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/coach/analytics/')({
  component: CoachAnalyticsPage,
})

function formatVolume(value: number): string {
  return Math.round(value).toLocaleString('fr-FR')
}

function volumeTooltip(value: unknown): [string, string] {
  return [`${formatVolume(Number(value))} kg·reps`, 'Volume']
}

function CoachAnalyticsPage() {
  const { data: clients, isLoading: clientsLoading, error: clientsError } = useCoachClients()
  const { data: workouts, isLoading, error } = useClientWorkouts(100)
  const isMobile = useIsMobile()

  const activeClients =
    clients?.filter((client) => client.status === 'active').length ?? 0
  const volumeByClient = computeWeeklyVolumeByClient(workouts ?? [])
  const totalSessions = workouts?.length ?? 0
  const activeAthleteIds = (clients ?? [])
    .filter((client) => client.status === 'active' && client.athlete_id)
    .map((client) => client.athlete_id!)
  const { data: lastWorkouts, isLoading: lastLoading } = useClientsLastWorkout(activeAthleteIds)
  const attention = clientsNeedingAttention(clients ?? [], lastWorkouts ?? [])
  const portfolioState = coachPortfolioState({
    loading: clientsLoading,
    error: clientsError,
    activeClients,
    pendingInvites: clients?.filter((client) => client.status === 'pending').length ?? 0,
  })
  // Sans client actif : un seul message « pas encore de données » au lieu de chiffres à zéro
  // et de graphiques vides. La rétention (anciens clients compris) garde son propre état vide.
  const firstRunCopy = isFirstRunState(portfolioState) ? analyticsFirstRunCopy(portfolioState) : null
  const showActivity = !firstRunCopy

  return (
    <div className="space-y-4">
      <CoachPageTitle title={'Statistiques'} />
      <PageHeader
        eyebrow="Coach"
        title="Statistiques"
        titleAction={<CoachHelpLink slug="statistiques" label="statistiques des clients" />}
        description="Rétention, volume et activité récente de vos clients."
      />

      {firstRunCopy ? (
        <CoachDeadEnd
          to="/coach/clients"
          title={firstRunCopy.title}
          actionLabel={firstRunCopy.actionLabel}
          actionIcon={
            portfolioState === 'pending' ? <Users className="size-4" /> : <UserPlus className="size-4" />
          }
          help={{ slug: 'statistiques', label: 'statistiques des clients' }}
          testId="coach-analytics-first-run"
        >
          {firstRunCopy.body}
        </CoachDeadEnd>
      ) : null}

      <div className={showActivity ? 'grid gap-3 sm:grid-cols-3' : 'hidden'}>
        <StatCard
          icon={<Users className="size-4" />}
          label="Clients actifs"
          value={String(activeClients)}
          tone="primary"
        />
        <StatCard
          icon={<Activity className="size-4" />}
          label="Séances récentes"
          value={String(totalSessions)}
          tone="secondary"
        />
        <StatCard
          icon={<Dumbbell className="size-4" />}
          label="Volume total (kg·reps)"
          value={formatVolume(volumeByClient.reduce((sum, row) => sum + row.volume, 0))}
          tone="accent"
        />
      </div>

      <Card className="rounded-2xl border-0" data-testid="coach-clients-attention" hidden={!showActivity}>
        <CardHeader>
          <CardTitle className="font-display font-black">Clients à relancer</CardTitle>
          <CardDescription>
            Clients actifs sans séance depuis {CLIENT_INACTIVITY_DAYS} jours ou plus.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {!lastLoading && attention.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tous vos clients actifs s’entraînent.</p>
          ) : null}
          {attention.map((client) => (
            <Link
              key={client.athleteId}
              to="/coach/clients/$athleteId"
              params={{ athleteId: client.athleteId }}
              className="flex items-center justify-between gap-2 min-h-11 rounded-xl bg-surface2 p-3 hover:bg-muted"
            >
              <span className="font-display font-bold">{client.name}</span>
              <Pill tone={client.daysSince == null ? 'accent' : 'default'}>
                {client.daysSince == null ? 'Aucune séance' : `${client.daysSince} j sans séance`}
              </Pill>
            </Link>
          ))}
        </CardContent>
      </Card>

      <CoachRetentionSection />

      <Card className="rounded-2xl border-0" hidden={!showActivity}>
        <CardHeader>
          <CardTitle className="font-display font-black">
            Volume par client
          </CardTitle>
          <CardDescription>
            Somme poids × reps sur les séances visibles (hors échauffement).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          ) : null}
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {describeActionError(error, 'Impossible de charger les séances.')}
            </p>
          ) : null}
          {!isLoading && !error && volumeByClient.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucune donnée — activez des clients et attendez leurs séances.
            </p>
          ) : null}
          {volumeByClient.length > 0 ? (
            <ChartFigure
              summary={summarizeDistribution({
                title: 'Volume par client',
                unit: 'kg·reps',
                items: volumeByClient.map((row) => ({ label: row.name, value: Math.round(row.volume) })),
              })}
              table={{
                headers: ['Client', 'Volume (kg·reps)'],
                rows: volumeByClient.map((row) => [row.name, formatVolume(row.volume)]),
              }}
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  {isMobile ? (
                    // Mobile : barres horizontales, les noms ne se chevauchent plus sous 400 px.
                    <BarChart data={volumeByClient} layout="vertical" margin={{ left: 0, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 12 }} tickFormatter={formatVolume} />
                      <YAxis type="category" dataKey="name" width={96} tick={{ fontSize: 12 }} />
                      <Tooltip formatter={volumeTooltip} />
                      <Bar dataKey="volume" name="Volume" fill="var(--chart-1)" radius={[0, 8, 8, 0]} />
                    </BarChart>
                  ) : (
                    <BarChart data={volumeByClient}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} tickFormatter={formatVolume} />
                      <Tooltip formatter={volumeTooltip} />
                      <Bar dataKey="volume" name="Volume" fill="var(--chart-1)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </ChartFigure>
          ) : null}
        </CardContent>
      </Card>

      {showActivity && !isLoading && !error ? (
        <CoachRecentSessions
          workouts={(workouts ?? []).slice(0, 15)}
          title="Séances récentes"
          showSeeAll={false}
          emptyText="Aucune séance sur la période."
        />
      ) : null}
    </div>
  )
}
