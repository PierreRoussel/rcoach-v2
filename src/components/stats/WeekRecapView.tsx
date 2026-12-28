import { Link } from '@tanstack/react-router'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { CloudOff, Share2 } from 'lucide-react'
import { lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from 'react'

import { AthleteEmptyState } from '@/components/app/AthleteEmptyState'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Skeleton } from '@/components/ui/skeleton'
import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useAllExercises } from '@/hooks/useExercises'
import { usePendingNutritionSyncSummary } from '@/hooks/usePendingNutritionSync'
import { useWeekRecap, type RecapBlock, type WeekRecapNutrition } from '@/hooks/useWeekRecap'
import { countLabel } from '@/lib/i18n/plural'
import { parseDateKey } from '@/lib/nutrition/dates'
import type { PersonalRecordHit } from '@/lib/stats/personal-records'
import type { RecapWeek } from '@/lib/stats/recap-week'
import { weekAmbiguousExerciseIds, weekRecordDelta, type WeekTraining } from '@/lib/stats/week-recap'
import { formatWeekDuration, formatWeekRecord, weekWorkStat } from '@/lib/stats/week-story'
import { cn } from '@/lib/utils'
import { formatExerciseInstanceLabel } from '@/lib/workout/exercise-labels'
import { formatKg, formatSignedPct } from '@/lib/workout/recap-metrics'
import {
  needsExerciseCatalogLookup,
  resolveExerciseDisplayName,
  resolveExerciseNameFr,
} from '@/lib/workout/translate-exercise-name'

// html-to-image et la story ne sont chargés qu'à l'ouverture du partage.
const WeekShareDialog = lazy(() =>
  import('@/components/stats/WeekShareDialog').then((module) => ({
    default: module.WeekShareDialog,
  })),
)

const kilos = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

const shortDate = (iso: string) => format(new Date(iso), 'd MMM', { locale: fr })

const dayName = (dayKey: string) =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(parseDateKey(dayKey))

/** Noms d'exercice dans la langue choisie, avec l'équipement s'il y en a plusieurs. */
function useRecordName(records: readonly PersonalRecordHit[], ambiguousIds: ReadonlySet<string>) {
  const locale = useExerciseLocale()
  const { data: catalog } = useAllExercises({
    enabled: records.some((hit) =>
      needsExerciseCatalogLookup({ id: hit.exerciseId, name_fr: hit.exerciseNameFr }),
    ),
  })
  return useCallback(
    (hit: PersonalRecordHit) => {
      const exercise = { id: hit.exerciseId, name: hit.exerciseName, name_fr: hit.exerciseNameFr }
      const name = resolveExerciseDisplayName(
        { ...exercise, name_fr: resolveExerciseNameFr(exercise, catalog) },
        locale,
      )
      return formatExerciseInstanceLabel(name, hit.equipment, {
        disambiguate: ambiguousIds.has(hit.exerciseId),
      })
    },
    [ambiguousIds, catalog, locale],
  )
}

function RecapCard<Data>({
  title,
  testId,
  block,
  errorMessage,
  children,
}: {
  title: string
  testId: string
  block: RecapBlock<Data>
  errorMessage: string
  children: (data: Data) => ReactNode
}) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <h2 className="m-0 text-base font-bold">{title}</h2>
      </CardHeader>
      <CardContent>
        {block.status === 'loading' ? (
          <div role="status" aria-label={`Chargement : ${title}`}>
            <Skeleton className="h-20" />
          </div>
        ) : null}
        {block.status === 'error' ? (
          <div className="space-y-3">
            <FeedbackMessage variant="error">{errorMessage}</FeedbackMessage>
            <Button type="button" variant="soft" size="sm" onClick={block.retry}>
              Réessayer
            </Button>
          </div>
        ) : null}
        {block.status === 'ready' ? children(block.data) : null}
      </CardContent>
    </Card>
  )
}

function Figure({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text2">{label}</dt>
      <dd className="m-0 text-xl font-bold tabular-nums">{value}</dd>
      {detail ? <dd className="m-0 text-xs text-text2 tabular-nums">{detail}</dd> : null}
    </div>
  )
}

function WeekDays({ week, perDay }: { week: RecapWeek; perDay: number[] }) {
  return (
    <ul className="flex justify-between gap-1" aria-label="Séances par jour">
      {week.dayKeys.map((dayKey, index) => {
        const count = perDay[index] ?? 0
        const name = dayName(dayKey)
        return (
          <li key={dayKey} className="flex flex-col items-center gap-1.5">
            <span className="sr-only">
              {name} : {count > 0 ? countLabel(count, 'séance') : 'aucune séance'}
            </span>
            <span
              aria-hidden
              className={cn(
                'grid size-8 place-items-center rounded-full text-sm font-bold tabular-nums',
                count > 0 ? 'bg-cta text-cta-fg' : 'bg-surface2',
              )}
            >
              {count > 1 ? count : null}
            </span>
            <span aria-hidden className="text-xs text-text2">
              {name.charAt(0).toUpperCase()}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function TrainingFigures({ week, training }: { week: RecapWeek; training: WeekTraining }) {
  if (training.sessions === 0) {
    return <p className="m-0 text-sm text-text2">Aucune séance terminée cette semaine.</p>
  }
  const work = weekWorkStat(training.totals)
  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-[28px] leading-none font-bold tabular-nums">
        {countLabel(training.sessions, 'séance')}
      </p>
      <WeekDays week={week} perDay={training.perDay} />
      {training.durationMinutes || work ? (
        <dl className="m-0 grid grid-cols-2 gap-4">
          {training.durationMinutes ? (
            <Figure label="Durée" value={formatWeekDuration(training.durationMinutes)} />
          ) : null}
          {work ? (
            <Figure
              label={work.label}
              value={work.value}
              detail={
                training.volumeChangePct != null
                  ? `${formatSignedPct(training.volumeChangePct)} sur la semaine d’avant`
                  : undefined
              }
            />
          ) : null}
        </dl>
      ) : null}
    </div>
  )
}

function RecordList({
  records,
  recordName,
}: {
  records: PersonalRecordHit[]
  recordName: (hit: PersonalRecordHit) => string
}) {
  if (records.length === 0) {
    return <p className="m-0 text-sm text-text2">Pas de nouveau record cette semaine.</p>
  }
  return (
    <ul className="space-y-3">
      {records.map((hit) => {
        const delta = weekRecordDelta(hit)
        return (
          <li
            key={`${hit.exerciseId}-${hit.equipment}-${hit.kinds.join()}`}
            className="flex items-start justify-between gap-3 text-sm"
          >
            <span className="min-w-0 break-words">{recordName(hit)}</span>
            <span className="shrink-0 text-right tabular-nums">
              <b>{formatWeekRecord(hit)}</b>
              {delta ? <span className="block text-xs text-text2">{delta}</span> : null}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function NutritionFigures({ week, nutrition }: { week: RecapWeek; nutrition: WeekRecapNutrition }) {
  const { avgKcal, avgProteinG, calorieTarget, loggedDays } = nutrition
  if (loggedDays === 0) {
    return <p className="m-0 text-sm text-text2">Aucun repas enregistré cette semaine.</p>
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm font-semibold">
        {countLabel(loggedDays, 'jour suivi', 'jours suivis')} sur 7
      </p>
      {avgKcal != null ? (
        <dl className="m-0 grid grid-cols-2 gap-4">
          <Figure
            label="Calories par jour"
            value={`${formatKg(avgKcal)} kcal`}
            detail={calorieTarget ? `Objectif actuel : ${formatKg(calorieTarget)} kcal` : undefined}
          />
          {avgProteinG ? <Figure label="Protéines par jour" value={`${avgProteinG} g`} /> : null}
        </dl>
      ) : null}
      <p className="m-0 text-xs text-text2">
        {avgKcal == null
          ? 'Les moyennes arrivent demain : la journée en cours n’est pas comptée.'
          : week.isCurrent
            ? 'Moyennes des jours suivis, sans la journée en cours.'
            : 'Moyennes des jours suivis.'}
      </p>
    </div>
  )
}

function PendingMealsNotice() {
  const { data } = usePendingNutritionSyncSummary()
  const count = data ? data.pending + data.failed : 0
  if (count === 0) return null
  return (
    <p
      className="flex items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-sm"
      data-testid="week-recap-pending-meals"
    >
      <CloudOff className="size-4 shrink-0" aria-hidden />
      {count === 1
        ? '1 modification de repas pas encore envoyée : elle n’est pas comptée ici.'
        : `${count} modifications de repas pas encore envoyées : elles ne sont pas comptées ici.`}
    </p>
  )
}

/** Contenu du récap d'une semaine accessible (SPEC-ATH-025). */
export function WeekRecapView({ week, todayKey }: { week: RecapWeek; todayKey: string }) {
  const { workouts, training, records, nutrition, weight } = useWeekRecap(week, todayKey)
  const ambiguousIds = useMemo(() => weekAmbiguousExerciseIds(workouts), [workouts])
  const hits = records.status === 'ready' ? records.data : null
  const recordName = useRecordName(hits ?? [], ambiguousIds)
  const [shareOpen, setShareOpen] = useState(false)
  // Compte les ouvertures : 0 = jamais ouvert, puis une nouvelle fenêtre (choix remis à « Séances »).
  const [shareCount, setShareCount] = useState(0)

  const sessions = training.status === 'ready' ? training.data.sessions : null
  const isEmpty =
    sessions === 0 &&
    nutrition.status === 'ready' &&
    nutrition.data.loggedDays === 0 &&
    weight.status === 'ready' &&
    weight.data === null
  const hideNutrition =
    nutrition.status === 'ready' &&
    nutrition.data.loggedDays === 0 &&
    nutrition.data.calorieTarget === null

  if (isEmpty) {
    return (
      <div className="space-y-4">
        <PendingMealsNotice />
        <AthleteEmptyState
          variant="card"
          title="Aucune activité cette semaine"
          testId="week-recap-empty"
          actions={
            week.isCurrent ? (
              <Button variant="pill" asChild>
                <Link to="/app/workout/active">Démarrer une séance</Link>
              </Button>
            ) : undefined
          }
        >
          {week.isCurrent
            ? 'Vos séances, vos records et vos repas apparaîtront ici.'
            : 'Aucune séance terminée ni aucun repas enregistré.'}
        </AthleteEmptyState>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <PendingMealsNotice />

      <RecapCard
        title="Séances"
        testId="week-recap-training"
        block={training}
        errorMessage="Impossible de charger vos séances."
      >
        {(data) => <TrainingFigures week={week} training={data} />}
      </RecapCard>

      {sessions ? (
        <>
          <RecapCard
            title={hits?.length ? countLabel(hits.length, 'nouveau record', 'nouveaux records') : 'Records'}
            testId="week-recap-records"
            block={records}
            errorMessage="Records indisponibles."
          >
            {(data) => <RecordList records={data} recordName={recordName} />}
          </RecapCard>
          {training.status === 'ready' && training.data.topMuscles.length > 0 ? (
            <RecapCard
              title="Muscles les plus travaillés"
              testId="week-recap-muscles"
              block={training}
              errorMessage=""
            >
              {(data) => <p className="m-0 text-sm">{data.topMuscles.join(' · ')}</p>}
            </RecapCard>
          ) : null}
        </>
      ) : null}

      {hideNutrition ? null : (
        <RecapCard
          title="Alimentation"
          testId="week-recap-nutrition"
          block={nutrition}
          errorMessage="Impossible de charger vos repas."
        >
          {(data) => <NutritionFigures week={week} nutrition={data} />}
        </RecapCard>
      )}

      {weight.status === 'ready' && weight.data === null ? null : (
        <RecapCard
          title="Poids"
          testId="week-recap-weight"
          block={weight}
          errorMessage="Impossible de charger vos pesées."
        >
          {(data) =>
            data ? (
              <dl className="m-0">
                <Figure
                  label="Dernière pesée de la semaine"
                  value={`${kilos(data.latestKg)} kg`}
                  detail={
                    data.deltaKg != null && data.referenceAt
                      ? `${data.deltaKg > 0 ? '+' : data.deltaKg < 0 ? '−' : ''}${kilos(Math.abs(data.deltaKg))} kg depuis le ${shortDate(data.referenceAt)}`
                      : undefined
                  }
                />
              </dl>
            ) : null
          }
        </RecapCard>
      )}

      {training.status === 'error' ? null : (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="pill"
            className="w-full"
            disabled={!sessions || records.status === 'loading'}
            onClick={() => {
              setShareCount((count) => count + 1)
              setShareOpen(true)
            }}
          >
            <Share2 className="size-4" aria-hidden />
            Partager ma semaine
          </Button>
          <p className="m-0 text-center text-xs text-text2">
            {sessions === 0
              ? 'Terminez une séance pour partager votre semaine.'
              : 'Le poids et les calories n’apparaissent jamais sur l’image.'}
          </p>
        </div>
      )}

      {shareCount > 0 && training.status === 'ready' ? (
        <Suspense fallback={null}>
          <WeekShareDialog
            key={shareCount}
            open={shareOpen}
            onOpenChange={setShareOpen}
            week={week}
            training={training.data}
            records={hits}
            nutrition={nutrition.status === 'ready' ? nutrition.data : null}
            recordName={recordName}
          />
        </Suspense>
      ) : null}
    </div>
  )
}
