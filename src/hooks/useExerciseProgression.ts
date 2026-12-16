import { useMemo } from 'react'

import {
  buildExerciseSessionRows,
  buildExerciseTimeline,
  compareBestLoadProgression,
  compareHighRpePerformance,
  findExerciseInCatalog,
  getBestPerformanceInPeriod,
  type StatsPeriod,
} from '@/lib/stats/exercise-progression'
import { useExerciseCatalogStats } from '@/hooks/useExerciseCatalogStats'
import type { WorkoutSummary } from '@/lib/graphql/operations'

export function useExerciseProgression(
  workouts: WorkoutSummary[] | undefined,
  exerciseId: string | undefined,
  period: StatsPeriod,
  /** Équipement de l'instance ; absent = toutes les lignes du mouvement. */
  equipment?: string | null,
) {
  const catalog = useExerciseCatalogStats(workouts)

  return useMemo(() => {
    if (!exerciseId) {
      return {
        catalogEntry: undefined,
        timeline: [],
        sessions: [],
        bestPerformance: { label: null, date: null, best1Rm: null },
        highRpeComparison: {
          currentOneRm: null,
          baselineOneRm: null,
          deltaKg: null,
          deltaPercent: null,
          currentSetLabel: null,
          baselineSetLabel: null,
          hasEnoughData: false,
        },
        loadComparison: {
          hasEnoughData: false,
          metric: null,
          baselineValue: null,
          currentValue: null,
          baselineLabel: null,
          currentLabel: null,
          baselinePeriodLabel: 'Il y a 3 mois',
          currentPeriodLabel: "Aujourd'hui",
          delta: null,
          deltaPercent: null,
        },
      }
    }

    const list = workouts ?? []
    const target = { exerciseId, equipment: equipment ?? null }

    return {
      catalogEntry: findExerciseInCatalog(catalog, exerciseId),
      timeline: buildExerciseTimeline(list, target, period),
      sessions: buildExerciseSessionRows(list, target, period),
      bestPerformance: getBestPerformanceInPeriod(list, target, period),
      highRpeComparison: compareHighRpePerformance(list, target, period),
      loadComparison: compareBestLoadProgression(list, target, period),
    }
  }, [catalog, equipment, exerciseId, period, workouts])
}
