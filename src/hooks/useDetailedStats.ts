import { useMemo } from 'react'

import {
  computeMuscleVolumeStats,
  computeRadarData,
  computeTopExerciseByZone,
  getBodyRegionIntensity,
} from '@/lib/stats/analytics'
import type { WorkoutSummary } from '@/lib/graphql/operations'
import { computeTrainingTotals, computeWeeklyStats } from '@/lib/stats/weekly-stats'

export function useDetailedStats(workouts: WorkoutSummary[] | undefined) {
  const weeklyStats = useMemo(() => computeWeeklyStats(workouts ?? []), [workouts])
  const totals = useMemo(() => computeTrainingTotals(workouts ?? []), [workouts])

  const muscleStats = useMemo(
    () => computeMuscleVolumeStats(workouts),
    [workouts],
  )

  const radarData = useMemo(() => computeRadarData(muscleStats), [muscleStats])

  const bodyIntensities = useMemo(
    () => getBodyRegionIntensity(muscleStats),
    [muscleStats],
  )

  const topByZone = useMemo(
    () => computeTopExerciseByZone(workouts),
    [workouts],
  )

  const totalSessions = workouts?.length ?? 0
  const activeZones = muscleStats.filter((item) => item.sets > 0).length

  return {
    weeklyStats,
    muscleStats,
    radarData,
    bodyIntensities,
    topByZone,
    totals,
    totalSessions,
    activeZones,
  }
}
