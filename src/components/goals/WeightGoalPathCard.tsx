import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useMemo } from 'react'

import { GoalProjectionPremiumBlur } from '@/components/goals/GoalProjectionPremiumBlur'
import { WeightGoalPathChart } from '@/components/goals/WeightGoalPathChart'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EstimateNotice, Pill } from '@/design-system'
import type { WeightEntry } from '@/lib/graphql/operations'
import { buildGoalPath, getGoalPathCopy } from '@/lib/goals/goal-path'
import {
  formatDailyCalorieGap,
  formatWeightKg,
  formatWeeklyRate,
  resolveGoalChartProjection,
  type StableWeightGoalProjection,
  type WeightGoal,
} from '@/lib/goals/weight-goal'

type WeightGoalPathCardProps = {
  goal: WeightGoal
  entries: WeightEntry[]
  projection: StableWeightGoalProjection | null
  /** Projection datée incluse dans l'abonnement. */
  entitled: boolean
  /** Mensurations ou profil nutrition manquants : aucune projection possible. */
  missingProfile: boolean
}

export function WeightGoalPathCard({
  goal,
  entries,
  projection,
  entitled,
  missingProfile,
}: WeightGoalPathCardProps) {
  const path = useMemo(
    () => buildGoalPath(goal, entries, resolveGoalChartProjection(goal, projection)),
    [goal, entries, projection],
  )
  if (!path) {
    return null
  }

  const { headline, encouragement } = getGoalPathCopy(path, goal)
  const projectedDate =
    projection && !projection.isReached && projection.weeklyRateKg > 0
      ? projection.projectedDate
      : null
  const isDatePast = projectedDate != null && projectedDate.getTime() <= path.current.time
  const nextStep = path.nextStep

  return (
    <Card data-testid="weight-goal-path-card">
      <CardHeader>
        <CardTitle className="font-display text-base font-black">
          Votre chemin vers {formatWeightKg(goal.target_weight_kg)}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="space-y-1">
          <p className="text-xl font-bold tabular-nums">{headline}</p>
          <p className="text-text2">{encouragement}</p>
        </div>

        <WeightGoalPathChart
          path={path}
          targetDate={entitled && !isDatePast ? projectedDate : null}
        />

        {projection && projectedDate ? (
          <GoalProjectionPremiumBlur entitled={entitled} showPremiumCta>
            <div className="space-y-2">
              {projection.paceStatus ? (
                <Pill
                  tone={
                    projection.paceStatus.status === 'ahead'
                      ? 'solid-secondary'
                      : projection.paceStatus.status === 'on_track'
                        ? 'accent'
                        : 'secondary'
                  }
                >
                  {projection.paceStatus.message}
                </Pill>
              ) : null}
              {isDatePast ? (
                <p>La date visée est passée. Pesez-vous pour la recalculer.</p>
              ) : (
                <>
                  {nextStep && !nextStep.isTarget ? (
                    <p>
                      Prochaine étape vers le{' '}
                      <span className="font-semibold">
                        {format(nextStep.time, 'd MMMM', { locale: fr })}
                      </span>
                    </p>
                  ) : null}
                  <p>
                    Objectif visé le{' '}
                    <span className="font-semibold text-brand-accent">
                      {format(projectedDate, 'd MMMM yyyy', { locale: fr })}
                    </span>
                  </p>
                </>
              )}
              <p className="text-text2">
                Rythme estimé : {formatWeeklyRate(projection.weeklyRateKg)}, avec un{' '}
                {formatDailyCalorieGap(projection.dailyDeficitKcal)}.
              </p>
            </div>
          </GoalProjectionPremiumBlur>
        ) : projection && !projection.isReached ? (
          <p className="text-text2">
            Ajustez votre objectif calorique pour estimer une date d’arrivée (
            {formatDailyCalorieGap(projection.dailyDeficitKcal)} actuellement).
          </p>
        ) : missingProfile && !path.isReached ? (
          <p className="text-text2">
            Complétez vos mensurations et votre profil nutrition via « Modifier l’objectif » pour
            estimer une date d’arrivée.
          </p>
        ) : null}

        {!path.isReached ? (
          <div className="space-y-1">
            {projectedDate ? (
              <p className="text-xs text-text3">
                Projection basée sur votre plan nutritionnel, actualisée à chaque pesée.
              </p>
            ) : null}
            <EstimateNotice />
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
