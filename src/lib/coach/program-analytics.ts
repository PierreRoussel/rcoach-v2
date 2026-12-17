import { getWeightedMuscles } from '@/lib/stats/muscle-weights'
import type { MuscleGroup } from '@/lib/workout/exercise-meta'
import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import type { ProgramSessionRecord } from '@/lib/coach/program-builder'

export type RealizedWorkoutForAnalytics = {
  program_session_id: string | null
  started_at: string
  workout_exercises: Array<{
    exercise: { muscle_group: string | null; secondary_muscle_groups?: string[] | null }
    sets: Array<{
      weight_kg: number | null
      reps: number | null
      set_type: string
    }>
  }>
}

function isWorkingSet(setType: string | undefined) {
  return setType !== 'warmup'
}

function setTonnage(weightKg: number | null, reps: number | null): number {
  if (weightKg == null || reps == null) {
    return 0
  }
  return weightKg * reps
}

export function tonnageFromSnapshot(snapshot: ProgramTemplateSnapshot): number {
  let total = 0
  for (const line of snapshot.exercises) {
    for (const set of line.sets) {
      if (!isWorkingSet(set.setType)) {
        continue
      }
      total += setTonnage(set.weightKg, set.reps)
    }
  }
  return total
}

export function setCountFromSnapshot(snapshot: ProgramTemplateSnapshot): number {
  let count = 0
  for (const line of snapshot.exercises) {
    for (const set of line.sets) {
      if (isWorkingSet(set.setType)) {
        count += 1
      }
    }
  }
  return count
}

export function muscleVolumeFromSnapshot(
  snapshot: ProgramTemplateSnapshot,
): Record<MuscleGroup, number> {
  const volume = emptyMuscleVolume()

  for (const line of snapshot.exercises) {
    let lineSets = 0
    for (const set of line.sets) {
      if (isWorkingSet(set.setType)) {
        lineSets += 1
      }
    }
    for (const { muscle, weight } of getWeightedMuscles({
      muscleGroup: line.muscleGroup,
      secondaryMuscleGroups: line.secondaryMuscleGroups,
    })) {
      volume[muscle] += lineSets * weight
    }
  }

  return volume
}

function emptyMuscleVolume(): Record<MuscleGroup, number> {
  return {
    chest: 0,
    back: 0,
    shoulders: 0,
    biceps: 0,
    triceps: 0,
    legs: 0,
    glutes: 0,
    abs: 0,
    full_body: 0,
    cardio: 0,
  }
}

export type WeeklyMuscleChartRow = {
  week: string
  weekIndex: number
} & Record<MuscleGroup, number>

export function computeWeeklyMuscleGroups(
  sessions: ProgramSessionRecord[],
): WeeklyMuscleChartRow[] {
  const byWeek = new Map<number, Record<MuscleGroup, number>>()

  for (const session of sessions) {
    const snapshot = parseProgramTemplateSnapshot(session.template_snapshot)
    if (!snapshot) {
      continue
    }
    const weekVolume =
      byWeek.get(session.week_index) ?? emptyMuscleVolume()
    const sessionVolume = muscleVolumeFromSnapshot(snapshot)
    for (const group of Object.keys(sessionVolume) as MuscleGroup[]) {
      weekVolume[group] += sessionVolume[group]
    }
    byWeek.set(session.week_index, weekVolume)
  }

  return [...byWeek.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([weekIndex, volume]) => ({
      week: `S${weekIndex + 1}`,
      weekIndex,
      ...volume,
    }))
}

export type FortnightSetsRow = {
  period: string
  periodIndex: number
  plannedSets: number
  realizedSets: number
}

export function computeSetsPerFortnight(
  sessions: ProgramSessionRecord[],
  workouts: RealizedWorkoutForAnalytics[] = [],
): FortnightSetsRow[] {
  const plannedByPeriod = new Map<number, number>()
  const realizedByPeriod = new Map<number, number>()

  for (const session of sessions) {
    const snapshot = parseProgramTemplateSnapshot(session.template_snapshot)
    if (!snapshot) {
      continue
    }
    const periodIndex = Math.floor(session.week_index / 2)
    plannedByPeriod.set(
      periodIndex,
      (plannedByPeriod.get(periodIndex) ?? 0) + setCountFromSnapshot(snapshot),
    )
  }

  const sessionWeekById = new Map(
    sessions.map((session) => [session.id, session.week_index]),
  )

  for (const workout of workouts) {
    if (!workout.program_session_id) {
      continue
    }
    const weekIndex = sessionWeekById.get(workout.program_session_id)
    if (weekIndex == null) {
      continue
    }
    const periodIndex = Math.floor(weekIndex / 2)
    let realized = 0
    for (const line of workout.workout_exercises) {
      for (const set of line.sets) {
        if (isWorkingSet(set.set_type)) {
          realized += 1
        }
      }
    }
    realizedByPeriod.set(
      periodIndex,
      (realizedByPeriod.get(periodIndex) ?? 0) + realized,
    )
  }

  const periodIndexes = new Set([
    ...plannedByPeriod.keys(),
    ...realizedByPeriod.keys(),
  ])

  return [...periodIndexes]
    .sort((a, b) => a - b)
    .map((periodIndex) => ({
      period: `Bloc ${periodIndex + 1}`,
      periodIndex,
      plannedSets: plannedByPeriod.get(periodIndex) ?? 0,
      realizedSets: realizedByPeriod.get(periodIndex) ?? 0,
    }))
}

export type TonnageTimelineRow = {
  week: string
  weekIndex: number
  plannedTonnage: number
  realizedTonnage: number
}

export function computeTonnageTimeline(
  sessions: ProgramSessionRecord[],
  workouts: RealizedWorkoutForAnalytics[] = [],
): TonnageTimelineRow[] {
  const plannedByWeek = new Map<number, number>()
  const realizedByWeek = new Map<number, number>()

  for (const session of sessions) {
    const snapshot = parseProgramTemplateSnapshot(session.template_snapshot)
    if (!snapshot) {
      continue
    }
    plannedByWeek.set(
      session.week_index,
      (plannedByWeek.get(session.week_index) ?? 0) + tonnageFromSnapshot(snapshot),
    )
  }

  const sessionWeekById = new Map(
    sessions.map((session) => [session.id, session.week_index]),
  )

  for (const workout of workouts) {
    if (!workout.program_session_id) {
      continue
    }
    const weekIndex = sessionWeekById.get(workout.program_session_id)
    if (weekIndex == null) {
      continue
    }
    let tonnage = 0
    for (const line of workout.workout_exercises) {
      for (const set of line.sets) {
        if (!isWorkingSet(set.set_type)) {
          continue
        }
        tonnage += setTonnage(set.weight_kg, set.reps)
      }
    }
    realizedByWeek.set(
      weekIndex,
      (realizedByWeek.get(weekIndex) ?? 0) + tonnage,
    )
  }

  const weekIndexes = new Set([...plannedByWeek.keys(), ...realizedByWeek.keys()])

  return [...weekIndexes]
    .sort((a, b) => a - b)
    .map((weekIndex) => ({
      week: `S${weekIndex + 1}`,
      weekIndex,
      plannedTonnage: Math.round(plannedByWeek.get(weekIndex) ?? 0),
      realizedTonnage: Math.round(realizedByWeek.get(weekIndex) ?? 0),
    }))
}