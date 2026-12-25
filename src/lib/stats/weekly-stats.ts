import { addWeeks, format, startOfWeek } from 'date-fns'

import type { WorkoutSummary } from '@/lib/graphql/operations'
import { isWorkingSet, setKindOf } from '@/lib/stats/exercise-metric'

export type WeeklyStatsPoint = {
  /** Lundi de la semaine, en heure locale (`yyyy-MM-dd`). */
  week: string
  /** « 21/12 » */
  label: string
  /** Charge externe × reps, en kg. */
  volume: number
  sets: number
}

export type TrainingTotals = {
  volume: number
  reps: number
  sets: number
  loadedSets: number
}

const mondayOf = (date: Date) => startOfWeek(date, { weekStartsOn: 1 })
const weekKey = (monday: Date) => format(monday, 'yyyy-MM-dd')

function workoutTotals(workout: WorkoutSummary): TrainingTotals {
  const totals: TrainingTotals = { volume: 0, reps: 0, sets: 0, loadedSets: 0 }
  for (const set of workout.workout_exercises.flatMap((line) => line.sets)) {
    if (!isWorkingSet(set)) continue
    totals.sets += 1
    totals.reps += set.reps ?? 0
    totals.volume += (set.weight_kg ?? 0) * (set.reps ?? 0)
    if (setKindOf(set) === 'load') totals.loadedSets += 1
  }
  return totals
}

/** Totaux hors échauffement. */
export function computeTrainingTotals(workouts: readonly WorkoutSummary[]): TrainingTotals {
  return workouts.map(workoutTotals).reduce(
    (sum, item) => ({
      volume: sum.volume + item.volume,
      reps: sum.reps + item.reps,
      sets: sum.sets + item.sets,
      loadedSets: sum.loadedSets + item.loadedSets,
    }),
    { volume: 0, reps: 0, sets: 0, loadedSets: 0 },
  )
}

/** Une entrée par semaine, de la première séance à la semaine en cours, semaines vides à 0. */
export function computeWeeklyStats(
  workouts: readonly WorkoutSummary[],
  now = new Date(),
): WeeklyStatsPoint[] {
  if (workouts.length === 0) return []
  const byWeek = new Map<string, TrainingTotals>()
  let first = mondayOf(now)
  let last = first
  for (const workout of workouts) {
    const monday = mondayOf(new Date(workout.started_at))
    if (monday < first) first = monday
    if (monday > last) last = monday
    const key = weekKey(monday)
    const totals = workoutTotals(workout)
    const current = byWeek.get(key)
    byWeek.set(key, {
      ...totals,
      volume: totals.volume + (current?.volume ?? 0),
      sets: totals.sets + (current?.sets ?? 0),
    })
  }

  const points: WeeklyStatsPoint[] = []
  // `addWeeks` compte en jours calendaires locaux : juste malgré les changements d'heure.
  for (let monday = first; monday <= last; monday = addWeeks(monday, 1)) {
    const key = weekKey(monday)
    const totals = byWeek.get(key)
    points.push({
      week: key,
      label: format(monday, 'dd/MM'),
      volume: Math.round(totals?.volume ?? 0),
      sets: totals?.sets ?? 0,
    })
  }
  return points
}
