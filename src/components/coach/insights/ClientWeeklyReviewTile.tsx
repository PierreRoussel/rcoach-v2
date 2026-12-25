import { Trophy } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'

import { Eyebrow, InsightTile } from '@/components/coach/insights/ClientInsightTiles'
import { WeeklyReviewActionButtons, WeeklyReviewWeekNav } from '@/components/coach/insights/weekly-review-controls'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { RC } from '@/components/workout/recap/colors'
import { CLIENT_WORKOUT_DAYS } from '@/hooks/useCoachClientInsights'
import {
  buildClientWeeklyReview,
  buildWeeklyReviewText,
  formatVolumeKg,
  formatWeeklyRecordSet,
  isWeeklyReviewEmpty,
  nutritionSummary,
  sessionsSummary,
  weekOffsetTitle,
  weekStartFromOffset,
  weightSummary,
  type WeeklyReviewInput,
} from '@/lib/coach/client-weekly-review'
import { NOT_SHARED_HOW_TO } from '@/lib/coach/data-sharing'
import { countLabel } from '@/lib/i18n/plural'

/**
 * Semaines consultables : l'historique de la fiche couvre CLIENT_WORKOUT_DAYS jours.
 * On garde une semaine de marge pour la comparaison avec la semaine précédente.
 */
export const WEEKLY_REVIEW_MAX_WEEKS_BACK = Math.floor(CLIENT_WORKOUT_DAYS / 7) - 2

type ClientWeeklyReviewTileProps = Omit<WeeklyReviewInput, 'weekOf'> & {
  clientName: string
  /** Adresse connue du client : active « Envoyer par email ». */
  email?: string | null
}

/** Cellule chiffrée du bilan (tuile de la fiche et page « Bilans de la semaine »). */
export function WeeklyReviewStat({
  label,
  children,
  hint,
  className = '',
}: {
  label: string
  children: ReactNode
  hint?: ReactNode
  className?: string
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 rounded-2xl bg-surface2 p-3 ${className}`}>
      <dt className="text-xs font-bold text-text2">{label}</dt>
      <dd className="m-0 text-base font-bold leading-snug text-foreground">{children}</dd>
      {hint ? <dd className="m-0 text-xs text-text3">{hint}</dd> : null}
    </div>
  )
}

/** « Bilan de la semaine » de la fiche client (SPEC-COACH-010, calculé à la volée). */
export function ClientWeeklyReviewTile({
  clientName,
  email,
  workouts,
  planned,
  meals,
  weights,
  calorieTarget,
  proteinTargetG,
  access,
  now,
}: ClientWeeklyReviewTileProps) {
  const [offset, setOffset] = useState(0)
  const { bodyMetrics, nutrition } = access
  const review = useMemo(() => {
    const reference = now ?? new Date()
    return buildClientWeeklyReview({
      weekOf: weekStartFromOffset(reference, offset),
      workouts,
      planned,
      meals,
      weights,
      calorieTarget,
      proteinTargetG,
      access: { bodyMetrics, nutrition },
      now: reference,
    })
  }, [offset, workouts, planned, meals, weights, calorieTarget, proteinTargetG, bodyMetrics, nutrition, now])
  const text = useMemo(() => buildWeeklyReviewText(review, clientName), [review, clientName])
  const isEmpty = isWeeklyReviewEmpty(review)

  const titleId = 'client-weekly-review-title'
  return (
    <InsightTile span={4} testId="client-tile-weekly-review">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Eyebrow>
            <span id={titleId}>Bilan de la semaine</span>
          </Eyebrow>
          <p className="m-0 mt-0.5 text-lg font-extrabold" aria-live="polite" data-testid="weekly-review-range">
            {weekOffsetTitle(offset)} <span className="font-semibold text-text2">· {review.rangeLabel}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <WeeklyReviewWeekNav offset={offset} onChange={setOffset} maxWeeksBack={WEEKLY_REVIEW_MAX_WEEKS_BACK} />
          <CoachHelpLink slug="fiche-client" label="le bilan de la semaine" />
        </div>
      </div>

      {isEmpty ? (
        <p className="m-0 mt-3 rounded-2xl bg-surface2 p-4 text-sm text-text2" data-testid="weekly-review-empty">
          Aucune séance, aucun repas ni aucune pesée enregistrés sur cette semaine.
        </p>
      ) : (
        <dl
          className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4"
          aria-labelledby={titleId}
          data-testid="weekly-review-stats"
        >
          <WeeklyReviewStat label="Séances" hint={review.sessions.prescribed > 0 ? `dont ${countLabel(review.sessions.prescribed, 'prescription réalisée', 'prescriptions réalisées')}` : undefined}>
            {sessionsSummary(review)}
          </WeeklyReviewStat>
          <WeeklyReviewStat label="Régularité" hint={review.avgRpe != null ? `RPE moyen ${review.avgRpe.toLocaleString('fr-FR')}` : undefined}>
            {review.activeDays} / 7 jours actifs
          </WeeklyReviewStat>
          <WeeklyReviewStat
            label="Volume"
            hint={
              review.volumeDeltaPct == null
                ? 'Semaine précédente sans volume'
                : `${review.volumeDeltaPct > 0 ? '+' : ''}${review.volumeDeltaPct} % vs semaine précédente (${formatVolumeKg(review.previousVolumeKg)})`
            }
          >
            {formatVolumeKg(review.volumeKg)}
          </WeeklyReviewStat>
          <WeeklyReviewStat
            label="FC moyenne"
            hint={
              review.heartRate.measuredCount > 0
                ? countLabel(review.heartRate.measuredCount, 'séance mesurée', 'séances mesurées')
                : 'Aucune séance mesurée par une montre'
            }
          >
            {review.heartRate.avgBpm != null ? `${review.heartRate.avgBpm} bpm` : '—'}
          </WeeklyReviewStat>
          <WeeklyReviewStat className="sm:col-span-2" label="Nutrition" hint={review.nutrition.shared ? undefined : NOT_SHARED_HOW_TO}>
            <span data-testid="weekly-review-nutrition">{nutritionSummary(review.nutrition)}</span>
          </WeeklyReviewStat>
          <WeeklyReviewStat className="sm:col-span-2" label="Poids" hint={review.weight.shared ? undefined : NOT_SHARED_HOW_TO}>
            <span data-testid="weekly-review-weight">{weightSummary(review.weight)}</span>
          </WeeklyReviewStat>
          <WeeklyReviewStat
            className="sm:col-span-2 xl:col-span-4"
            label="Records"
            hint="Meilleure série (1RM estimé, lest ou reps) au-dessus des 4 derniers mois de séances."
          >
              {review.records.length === 0 ? (
                'Aucun record cette semaine'
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="weekly-review-records">
                  {review.records.map((record) => (
                    <li key={`${record.exerciseName}-${record.weightKg}`} className="flex items-center gap-2">
                      <Trophy className="size-4 shrink-0" style={{ color: RC.gold }} aria-hidden />
                      <span className="min-w-0 truncate">{record.exerciseName}</span>
                      <span className="shrink-0 font-semibold text-text2">
                        {formatWeeklyRecordSet(record)}
                      </span>
                    </li>
                  ))}
                </ul>
            )}
          </WeeklyReviewStat>
        </dl>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <WeeklyReviewActionButtons text={text} review={review} clientName={clientName} email={email} />
      </div>
    </InsightTile>
  )
}
