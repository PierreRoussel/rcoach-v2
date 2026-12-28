import { createFileRoute, Link } from '@tanstack/react-router'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import {
  AdherenceTile,
  DietTile,
  FrequencyTile,
  HabitsTile,
  HeartRateTile,
  MusclesTile,
  ProgramCalendarTile,
  RecentSessionsTile,
  RiskTile,
  RpeTile,
  VolumeTile,
  WeeklyAttendanceTile,
  WeightTile,
  NotSharedTile,
} from '@/components/coach/insights/ClientInsightTiles'
import { resolveCoachDataAccess } from '@/lib/coach/data-sharing'
import { ClientPrescriptionsCard } from '@/components/coach/ClientPrescriptionsCard'
import { CoachClientActions } from '@/components/coach/CoachClientActions'
import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { CoachPageSkeleton } from '@/components/coach/CoachPageSkeleton'
import { BodyMetricsDialog, MaintenanceTile, type BodyView } from '@/components/coach/insights/BodyMetricsDialog'
import { ClientWeeklyReviewTile } from '@/components/coach/insights/ClientWeeklyReviewTile'
import { PrescriptionOutcomesTile } from '@/components/coach/insights/PrescriptionOutcomesTile'
import { ClientBillingTile } from '@/components/coach/client-record/ClientBillingTile'
import { ClientIdentityTile } from '@/components/coach/client-record/ClientIdentityTile'
import { ClientSharingRequestCard } from '@/components/coach/client-record/ClientSharingRequestCard'
import { Button } from '@/components/ui/button'
import { PageHeader, Pill, QueryErrorState } from '@/design-system'
import { useCoachClients } from '@/hooks/useCoach'
import { useCoachClientInsights } from '@/hooks/useCoachClientInsights'
import { useCoachEvents, useMarkCoachEventsRead } from '@/hooks/useCoachEvents'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  RISK_LABELS,
  buildDietSummary,
  buildHabitGrid,
  buildWeeklyAttendance,
  buildWeightTrend,
  computeAdherence,
  computeEngagementRisk,
  muscleSetShare,
  pickCurrentProgram,
  plannedSessionsFromPrograms,
  programEndDate,
  type RiskLevel,
} from '@/lib/coach/client-insights'
import { estimateBmr, estimateMaintenance } from '@/lib/coach/body-metrics'
import { ageFromBirthDate, clientFullName } from '@/lib/coach/client-identity'
import { isClientRecordClosed } from '@/lib/coach/client-invitations'
import { scheduledDateForSession } from '@/lib/coach/program-builder'
import { countLabel } from '@/lib/i18n/plural'

export const Route = createFileRoute('/coach/clients/$athleteId')({
  component: CoachClientDetailPage,
})

const RISK_TONE: Record<RiskLevel, 'secondary' | 'accent' | 'purple'> = {
  ok: 'secondary',
  watch: 'accent',
  risk: 'purple',
}

function CoachClientDetailPage() {
  const { athleteId } = Route.useParams()
  const { data, isLoading, error, refetch } = useCoachClientInsights(athleteId)
  const { data: clients } = useCoachClients()
  const { user } = useAuth()
  // Profil sportif du coach : même fiche, sans suivi client (identité, facturation, décrochage).
  const isSelf = Boolean(user?.id) && user?.id === athleteId
  const relation = useMemo(
    () =>
      isSelf
        ? null
        : clients?.find((c) => c.athlete_id === athleteId && c.status === 'active') ??
      clients?.find((c) => c.athlete_id === athleteId) ??
      null,
    [clients, athleteId, isSelf],
  )
  const clientSince = relation?.created_at ?? null
  // Opt-in athlète : poids/mensurations et nutrition masqués tant qu'il ne les partage pas.
  const access = resolveCoachDataAccess(relation, isSelf)
  const clientLink = relation?.status === 'active' ? relation : null
  // Athlète parti (ou archivé) : plus de fiche, un état clair au lieu de tuiles vides.
  const closed =
    Boolean(data) &&
    isClientRecordClosed({
      isSelf,
      hasProfile: Boolean(data?.profile),
      relationStatus: clients ? (relation?.status ?? null) : undefined,
    })
  const profile = closed ? null : (data?.profile ?? null)
  // P1-12 : ouvrir la fiche marque les notifications de cet athlète comme lues.
  const { byAthlete: coachEvents } = useCoachEvents()
  const hasUnread = (coachEvents.get(athleteId)?.unread ?? 0) > 0
  const { mutate: markRead } = useMarkCoachEventsRead()
  useEffect(() => {
    if (hasUnread) markRead(athleteId)
  }, [athleteId, hasUnread, markRead])
  const [bodyView, setBodyView] = useState<BodyView | null>(null)

  const insights = useMemo(() => {
    if (!data) return null
    const now = new Date()
    const planned = plannedSessionsFromPrograms(data.programs)
    const program = pickCurrentProgram(data.programs, now)
    const programStart = program ? scheduledDateForSession(program.start_date, 0, 0) : null
    const programEnd = program ? programEndDate(program) : null
    const lastWorkoutAt = data.workouts[0]?.started_at ?? null
    return {
      now,
      planned,
      program,
      programRange:
        programStart && programEnd
          ? `Du ${format(programStart, 'd MMM', { locale: fr })} au ${format(programEnd, 'd MMM yyyy', { locale: fr })} · ${countLabel(program?.duration_weeks ?? 0, 'semaine')}`
          : null,
      lastWorkoutAt,
      risk: computeEngagementRisk({
        workouts: data.workouts,
        planned,
        mealDates: data.meals.map((m) => m.logged_date),
        clientSince,
        now,
      }),
      adherence: computeAdherence(planned, data.workouts, now, 28),
      weeks: buildWeeklyAttendance(data.workouts, planned, now, 12),
      habits: buildHabitGrid(data.workouts, now),
      diet: buildDietSummary(data.meals, data.calorieTarget, now, 28),
      weight: buildWeightTrend(data.weights, now),
      muscles: muscleSetShare(data.workouts, now),
      maintenance: estimateMaintenance(data.meals, data.weights, now),
      // Âge : date de naissance de la fiche (coach) en priorité, sinon l'âge saisi par l'athlète.
      bmr: estimateBmr({
        sex: data.measurements?.sex,
        age: ageFromBirthDate(relation?.birth_date, now) ?? data.measurements?.age,
        heightCm: data.measurements?.height_cm,
        weightKg: data.weights.at(-1)?.weight_kg,
      }),
    }
  }, [data, clientSince, relation?.birth_date])

  const name = isSelf
    ? data?.profile?.display_name || 'Moi-même'
    : clientFullName(relation, data?.profile?.display_name ?? 'Client')

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4">
      <CoachPageTitle title={isSelf ? 'Mon profil sportif' : `${name} · Fiche client`} />
      <Button variant="tonal" size="sm" className="rounded-full" asChild>
        <Link to="/coach/clients">
          <ArrowLeft className="mr-1 size-4" />
          Clients
        </Link>
      </Button>

      <div className="flex flex-wrap items-end justify-between gap-3">
        {isSelf ? (
          <PageHeader
            eyebrow="Mon profil sportif"
            title={name}
            description="Vos propres statistiques, comme pour un client : assiduité, habitudes, diète et programme."
          />
        ) : (
          <PageHeader eyebrow="Fiche client" title={name} description="Tout le suivi du client sur une page : assiduité, habitudes, diète, programme et signaux de décrochage." />
        )}
        {isSelf ? (
          <Pill tone="primary" className="shrink-0 text-sm">
            Moi-même
          </Pill>
        ) : insights && !closed ? (
          <Pill tone={RISK_TONE[insights.risk.level]} className="shrink-0 text-sm">
            {RISK_LABELS[insights.risk.level]} · {insights.risk.score}/100
          </Pill>
        ) : null}
      </div>

      {isLoading ? <CoachPageSkeleton variant="record" /> : null}
      {error ? (
        <QueryErrorState
          error={error}
          onRetry={() => void refetch()}
          fallbackMessage="Impossible de charger la fiche de ce client."
        />
      ) : null}
      {profile && !isSelf ? (
        <CoachClientActions athleteId={athleteId} clientLinkId={clientLink?.id ?? null} clientName={name} />
      ) : null}

      {closed ? (
        <CoachDeadEnd to="/coach/clients" actionLabel="Voir mes clients">
          {relation
            ? 'Ce client ne fait plus partie de vos athlètes : il a quitté votre suivi ou vous l’avez archivé. Son historique n’est plus visible.'
            : 'Ce client n’est pas (ou plus) rattaché à votre compte coach.'}
        </CoachDeadEnd>
      ) : null}

      {relation && profile ? (
        <div className="rcp rcp-coach" data-testid="coach-client-record">
          <div className="rcp-cgrid">
            <ClientIdentityTile client={relation} />
            <ClientBillingTile coachClientId={relation.id} />
          </div>
        </div>
      ) : null}

      {clientLink && profile ? <ClientSharingRequestCard relation={clientLink} clientName={name} /> : null}

      {insights && data && profile ? (
        <div className="rcp rcp-coach" data-testid="coach-client-detail">
          <div className="rcp-cgrid">
            {isSelf ? null : <RiskTile risk={insights.risk} />}
            <AdherenceTile adherence={insights.adherence} />
            <FrequencyTile risk={insights.risk} lastWorkoutAt={insights.lastWorkoutAt} />
            <HeartRateTile workouts={data.workouts} />

            <ClientWeeklyReviewTile
              clientName={name}
              email={isSelf ? null : relation?.contact_email ?? relation?.invited_email ?? null}
              workouts={data.workouts}
              planned={insights.planned}
              meals={data.meals}
              weights={data.weights}
              calorieTarget={data.calorieTarget}
              proteinTargetG={data.proteinTargetG}
              access={access}
              now={insights.now}
            />

            <ProgramCalendarTile
              athleteId={athleteId}
              programId={isSelf ? null : insights.program?.id ?? null}
              programName={insights.program?.name ?? null}
              programRange={insights.programRange}
              planned={insights.planned}
              workouts={data.workouts}
              now={insights.now}
            />

            <WeeklyAttendanceTile weeks={insights.weeks} />
            <RpeTile weeks={insights.weeks} />
            <VolumeTile weeks={insights.weeks} />

            {access.nutrition ? (
              <DietTile diet={insights.diet} onOpen={() => setBodyView('diet')} />
            ) : (
              <NotSharedTile title="Diète" testId="client-tile-diet-not-shared" />
            )}
            <HabitsTile habits={insights.habits} />

            {access.bodyMetrics ? (
              <WeightTile weight={insights.weight} onOpen={() => setBodyView('weight')} />
            ) : (
              <NotSharedTile title="Poids" testId="client-tile-weight-not-shared" />
            )}
            <MusclesTile muscles={insights.muscles} />
            {access.bodyMetrics && access.nutrition ? (
              <MaintenanceTile estimate={insights.maintenance} bmr={insights.bmr} />
            ) : (
              <NotSharedTile title="Maintenance" testId="client-tile-maintenance-not-shared" />
            )}
            <RecentSessionsTile workouts={data.workouts} athleteId={athleteId} />
          </div>
          <div className="mt-4">
            <ClientPrescriptionsCard athleteId={athleteId} workouts={data.workouts} />
          </div>
          <div className="mt-4">
            <PrescriptionOutcomesTile athleteId={athleteId} />
          </div>
          <BodyMetricsDialog
            open={bodyView != null}
            onOpenChange={(open) => (open ? null : setBodyView(null))}
            initialView={bodyView ?? 'diet'}
            meals={data.meals}
            weights={data.weights}
            target={data.calorieTarget}
            now={insights.now}
          />
        </div>
      ) : null}
    </div>
  )
}
