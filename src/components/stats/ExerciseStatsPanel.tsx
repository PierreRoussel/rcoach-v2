import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useMemo } from 'react'

import { ExerciseHighRpeCard } from '@/components/stats/ExerciseHighRpeCard'
import { ExerciseLoadComparisonCard } from '@/components/stats/ExerciseLoadComparisonCard'
import { ExercisePeriodSelector } from '@/components/stats/ExercisePeriodSelector'
import { ExerciseProgressChart } from '@/components/stats/ExerciseProgressChart'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Pill } from '@/design-system'
import { useStatsWorkouts } from '@/hooks/useStatsWorkouts'
import { useAllExercises } from '@/hooks/useExercises'
import { useExerciseProgression } from '@/hooks/useExerciseProgression'
import { useMyProfile } from '@/hooks/useProfile'
import type { StatsPeriod } from '@/lib/stats/exercise-progression'
import { exercisePeriodToStatsWorkoutFetchPeriod } from '@/lib/stats/stats-workout-period'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'
import { describeActionError } from '@/lib/ui/query-error'

type ExerciseStatsPanelProps = {
  exerciseId: string
  /** Instance affichée (mouvement × équipement) ; absent = toutes les lignes. */
  equipment?: string | null
  fallbackName?: string
  fallbackMuscleGroup?: string | null
  fallbackEquipment?: string | null
  period: StatsPeriod
  onPeriodChange: (period: StatsPeriod) => void
  showSummaryLine?: boolean
  layout?: 'full' | 'drawer'
}

export function ExerciseStatsPanel({
  exerciseId,
  equipment,
  fallbackName,
  fallbackMuscleGroup,
  fallbackEquipment,
  period,
  onPeriodChange,
  showSummaryLine = true,
  layout = 'full',
}: ExerciseStatsPanelProps) {
  const isDrawerLayout = layout === 'drawer'
  const { data: profile } = useMyProfile()
  const rpeEnabled = profile?.rpe_enabled ?? false
  const { workouts, isLoading, isLoadingAll, error } = useStatsWorkouts(
    exercisePeriodToStatsWorkoutFetchPeriod(period),
  )
  const { data: allExercises = [] } = useAllExercises()

  const {
    catalogEntry,
    timeline,
    sessions,
    bestPerformance,
    highRpeComparison,
    loadComparison,
  } = useExerciseProgression(workouts, exerciseId, period, equipment)
  const equipmentLabel = equipment ? formatEquipmentLabel(equipment) : null

  const exerciseMeta = useMemo(() => {
    if (catalogEntry) {
      return catalogEntry
    }

    const fromCatalog = allExercises.find((exercise) => exercise.id === exerciseId)
    if (!fromCatalog) {
      if (!fallbackName) {
        return null
      }

      return {
        exerciseId,
        name: fallbackName,
        muscleGroup: fallbackMuscleGroup ?? null,
        equipment: fallbackEquipment ?? null,
        sessionCount: 0,
        lastDate: '',
        currentPerformance: null,
      }
    }

    return {
      exerciseId: fromCatalog.id,
      name: fromCatalog.name,
      nameFr: fromCatalog.name_fr ?? null,
      muscleGroup: fromCatalog.muscle_group,
      equipment: fromCatalog.equipment,
      sessionCount: 0,
      lastDate: '',
      currentPerformance: null,
    }
  }, [
    allExercises,
    catalogEntry,
    exerciseId,
    fallbackEquipment,
    fallbackMuscleGroup,
    fallbackName,
  ])

  if (isLoading || isLoadingAll) {
    return <p className="text-sm text-muted-foreground">Chargement…</p>
  }

  if (error) {
    return (
      <p className="text-sm text-destructive">
        {describeActionError(error, 'Erreur de chargement')}
      </p>
    )
  }

  if (!exerciseMeta) {
    return <p className="text-sm text-destructive">Exercice introuvable.</p>
  }

  return (
    <div className="space-y-4">
      {showSummaryLine ? (
        <p className="text-sm text-muted-foreground">
          {[
            MUSCLE_GROUP_LABELS[normalizeMuscleGroup(exerciseMeta.muscleGroup)],
            equipmentLabel ?? formatEquipmentLabel(exerciseMeta.equipment),
            catalogEntry
              ? `${catalogEntry.sessionCount} séance${catalogEntry.sessionCount > 1 ? 's' : ''}`
              : 'Jamais réalisé',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      ) : null}

      {!isDrawerLayout ? (
        <ExercisePeriodSelector value={period} onChange={onPeriodChange} />
      ) : null}

      {catalogEntry == null ? (
        <div className="rounded-[20px] bg-surface px-5 py-6 text-center">
          <p className="text-sm text-muted-foreground">
            Cet exercice n&apos;a pas encore été réalisé dans une séance enregistrée.
          </p>
        </div>
      ) : (
        <>
          {!isDrawerLayout ? (
            <>
              <ExerciseLoadComparisonCard comparison={loadComparison} />

              <Card>
                <CardHeader>
                  <CardTitle className="font-display font-black">
                    Performance actuelle
                  </CardTitle>
                  <CardDescription>
                    Meilleure série sur la période sélectionnée.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="font-data text-2xl font-bold">
                    {bestPerformance.label ?? '—'}
                  </p>
                  {bestPerformance.date ? (
                    <p className="text-xs text-muted-foreground">
                      Pic de la période · {bestPerformance.date}
                    </p>
                  ) : null}
                  {bestPerformance.best1Rm != null ? (
                    <Pill tone="solid-accent">
                      {Math.round(bestPerformance.best1Rm)} kg est. 1RM
                    </Pill>
                  ) : null}
                </CardContent>
              </Card>

              <ExerciseHighRpeCard
                comparison={highRpeComparison}
                rpeEnabled={rpeEnabled}
              />
            </>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="font-display font-black">Progression</CardTitle>
              <CardDescription>
                Évolution du 1RM estimé par séance.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ExerciseProgressChart timeline={timeline} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-display font-black">
                Séances récentes
              </CardTitle>
              <CardDescription>
                Les 10 dernieres occurrences dans la période.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="exercise-stats-empty">
                  {equipmentLabel
                    ? `Aucune séance avec ${equipmentLabel} sur cette période.`
                    : 'Aucune séance sur cette période.'}
                </p>
              ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-xl bg-surface2">
                  {sessions.map((session) => (
                    <li
                      key={`${session.workoutId}-${session.date}`}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium capitalize text-muted-foreground">
                          {format(parseISO(session.date), 'EEE d MMM yyyy', {
                            locale: fr,
                          })}
                        </p>
                        <p className="truncate text-sm font-display font-bold">
                          {session.workoutTitle}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-data text-xs font-medium">
                          {session.topSetLabel ?? '—'}
                        </p>
                        {session.maxRpe != null ? (
                          <p className="text-xs text-muted-foreground">
                            RPE max {session.maxRpe}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
