import { ChevronLeft, ChevronRight, Copy, Mail, Trophy } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { Eyebrow, InsightTile } from '@/components/coach/insights/ClientInsightTiles'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { Button } from '@/components/ui/button'
import { RC } from '@/components/workout/recap/colors'
import { CLIENT_WORKOUT_DAYS } from '@/hooks/useCoachClientInsights'
import {
  buildClientWeeklyReview,
  buildWeeklyReviewText,
  formatVolumeKg,
  nutritionSummary,
  sessionsSummary,
  weekStartFromOffset,
  weeklyReviewMailto,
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

function Stat({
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

function weekTitle(offset: number) {
  if (offset === 0) return 'Cette semaine'
  if (offset === -1) return 'Semaine dernière'
  return `Il y a ${-offset} semaines`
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
  const isEmpty =
    review.sessions.done === 0 &&
    review.sessions.planned === 0 &&
    (!review.nutrition.shared || review.nutrition.loggedDays === 0) &&
    (!review.weight.shared || review.weight.entries === 0)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Bilan copié : collez-le dans un message ou un email.')
    } catch {
      toast.error('Copie impossible : sélectionnez le texte du bilan à la main.')
    }
  }

  const titleId = 'client-weekly-review-title'
  return (
    <InsightTile span={4} testId="client-tile-weekly-review">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Eyebrow>
            <span id={titleId}>Bilan de la semaine</span>
          </Eyebrow>
          <p className="m-0 mt-0.5 text-lg font-extrabold" aria-live="polite" data-testid="weekly-review-range">
            {weekTitle(offset)} <span className="font-semibold text-text2">· {review.rangeLabel}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="tonal"
            size="icon-tonal"
            aria-label="Semaine précédente"
            disabled={offset <= -WEEKLY_REVIEW_MAX_WEEKS_BACK}
            onClick={() => setOffset((value) => value - 1)}
          >
            <ChevronLeft className="size-5" aria-hidden />
          </Button>
          {offset !== 0 ? (
            <Button type="button" variant="tonal" size="sm" onClick={() => setOffset(0)}>
              Cette semaine
            </Button>
          ) : null}
          <Button
            type="button"
            variant="tonal"
            size="icon-tonal"
            aria-label="Semaine suivante"
            disabled={offset >= 0}
            onClick={() => setOffset((value) => value + 1)}
          >
            <ChevronRight className="size-5" aria-hidden />
          </Button>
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
          <Stat label="Séances" hint={review.sessions.prescribed > 0 ? `dont ${countLabel(review.sessions.prescribed, 'prescription réalisée', 'prescriptions réalisées')}` : undefined}>
            {sessionsSummary(review)}
          </Stat>
          <Stat label="Régularité" hint={review.avgRpe != null ? `RPE moyen ${review.avgRpe.toLocaleString('fr-FR')}` : undefined}>
            {review.activeDays} / 7 jours actifs
          </Stat>
          <Stat
            label="Volume"
            hint={
              review.volumeDeltaPct == null
                ? 'Semaine précédente sans volume'
                : `${review.volumeDeltaPct > 0 ? '+' : ''}${review.volumeDeltaPct} % vs semaine précédente (${formatVolumeKg(review.previousVolumeKg)})`
            }
          >
            {formatVolumeKg(review.volumeKg)}
          </Stat>
          <Stat
            label="FC moyenne"
            hint={
              review.heartRate.measuredCount > 0
                ? countLabel(review.heartRate.measuredCount, 'séance mesurée', 'séances mesurées')
                : 'Aucune séance mesurée par une montre'
            }
          >
            {review.heartRate.avgBpm != null ? `${review.heartRate.avgBpm} bpm` : '—'}
          </Stat>
          <Stat className="sm:col-span-2" label="Nutrition" hint={review.nutrition.shared ? undefined : NOT_SHARED_HOW_TO}>
            <span data-testid="weekly-review-nutrition">{nutritionSummary(review.nutrition)}</span>
          </Stat>
          <Stat className="sm:col-span-2" label="Poids" hint={review.weight.shared ? undefined : NOT_SHARED_HOW_TO}>
            <span data-testid="weekly-review-weight">{weightSummary(review.weight)}</span>
          </Stat>
          <Stat
            className="sm:col-span-2 xl:col-span-4"
            label="Records"
            hint="Meilleure série (1RM estimé) au-dessus des 4 derniers mois de séances."
          >
              {review.records.length === 0 ? (
                'Aucun record cette semaine'
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="weekly-review-records">
                  {review.records.map((record) => (
                    <li key={record.exerciseName} className="flex items-center gap-2">
                      <Trophy className="size-4 shrink-0" style={{ color: RC.gold }} aria-hidden />
                      <span className="min-w-0 truncate">{record.exerciseName}</span>
                      <span className="shrink-0 font-semibold text-text2">
                        {record.weightKg.toLocaleString('fr-FR')} kg × {record.reps}
                      </span>
                    </li>
                  ))}
                </ul>
            )}
          </Stat>
        </dl>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="define" onClick={() => void copy()} data-testid="weekly-review-copy">
          <Copy className="size-4" aria-hidden />
          Copier le bilan
        </Button>
        {email ? (
          <Button variant="soft" size="sm" asChild>
            <a href={weeklyReviewMailto(email, clientName, review)} aria-label={`Envoyer le bilan par email à ${clientName}`}>
              <Mail className="size-4" aria-hidden />
              Envoyer par email
            </a>
          </Button>
        ) : null}
      </div>
    </InsightTile>
  )
}
