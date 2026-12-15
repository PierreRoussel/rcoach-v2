import type { NhostClient } from '@nhost/nhost-js'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useAuth } from '@/lib/nhost/AuthProvider'
import { useStatsWorkouts } from '@/hooks/useStatsWorkouts'
import { useMaxHeartRate } from '@/hooks/useHeartRateSettings'
import { useCurrentWeightKg } from '@/hooks/useWeightGoal'
import {
  GET_WORKOUT_RECAP_EXTRAS,
  UPSERT_WORKOUT_HEART_RATE,
  type WorkoutDetail,
  type WorkoutRecapExtras,
  type WorkoutSummary,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { computeWorkoutBodyIntensities } from '@/lib/stats/exercise-body-intensities'
import {
  computeWorkoutVolume,
  detectWorkoutPersonalRecords,
  estimateWorkoutCalories,
  type PersonalRecordHit,
} from '@/lib/stats/workout-metrics'
import {
  historyToRecapInputs,
  parsePgIntArray,
  summaryToRecapInput,
  toPgIntArray,
  type SetCompletedAtMap,
} from '@/lib/workout/recap-input'
import { buildRecapModel, type RecapModel } from '@/lib/workout/recap-metrics'

/** Lecture tolérante : schéma non migré → null (repli sans horodatage ni FC). */
export async function fetchWorkoutRecapExtras(
  nhost: NhostClient,
  workoutId: string,
): Promise<WorkoutRecapExtras | null> {
  try {
    const data = await graphqlRequest<{ workouts_by_pk: WorkoutRecapExtras | null }>(
      nhost,
      GET_WORKOUT_RECAP_EXTRAS,
      { id: workoutId },
    )
    return data.workouts_by_pk
  } catch {
    return null
  }
}

/** Enregistre la FC agrégée pour pouvoir repartager depuis l'historique (best effort). */
export async function saveWorkoutHeartRate(
  nhost: NhostClient,
  input: {
    workoutId: string
    perMinute: number[]
    zoneMinutes: number[]
    avgBpm: number
    maxBpm: number
  },
) {
  try {
    await graphqlRequest(nhost, UPSERT_WORKOUT_HEART_RATE, {
      object: {
        workout_id: input.workoutId,
        per_minute: toPgIntArray(input.perMinute),
        zone_minutes: toPgIntArray(input.zoneMinutes),
        avg_bpm: Math.round(input.avgBpm),
        max_bpm: Math.round(input.maxBpm),
      },
    })
  } catch {
    // Schéma pas encore migré ou hors ligne : le récap immédiat n'en dépend pas.
  }
}

export function buildRecapFromStoredWorkout(input: {
  workout: WorkoutDetail | WorkoutSummary
  extras: WorkoutRecapExtras | null
  history: WorkoutSummary[]
  bodyWeightKg?: number | null
  maxHeartRate?: number
}): { model: RecapModel; records: PersonalRecordHit[] } {
  const { workout, extras, history } = input
  const completedAt: SetCompletedAtMap = new Map()
  for (const entry of extras?.workout_exercises ?? []) {
    for (const set of entry.sets) {
      completedAt.set(`${entry.id}:${set.set_index}`, set.completed_at)
    }
  }

  const recapWorkout = summaryToRecapInput(
    { ...workout, session_mode: extras?.session_mode ?? null },
    completedAt,
  )
  const records = detectWorkoutPersonalRecords(workout, history)
  const volumeKg = computeWorkoutVolume(workout)
  const completedSets = workout.workout_exercises.reduce(
    (sum, entry) => sum + entry.sets.filter((set) => set.set_type !== 'warmup').length,
    0,
  )
  const heartRow = extras?.heart_rate ?? null
  const heartRate =
    heartRow && heartRow.avg_bpm != null && heartRow.max_bpm != null
      ? {
          avgBpm: heartRow.avg_bpm,
          maxBpm: heartRow.max_bpm,
          perMinute: parsePgIntArray(heartRow.per_minute),
        }
      : null

  const model = buildRecapModel({
    workout: recapWorkout,
    history: historyToRecapInputs(history),
    records,
    bodyIntensities: computeWorkoutBodyIntensities(
      workout.workout_exercises.map((entry) => ({
        muscleGroup: entry.exercise?.muscle_group ?? null,
        sets: entry.sets.map((set) => ({
          setType: set.set_type,
          weightKg: set.weight_kg,
          reps: set.reps,
          completedAt: 'stored',
        })),
      })),
    ),
    kcal: estimateWorkoutCalories({
      startedAt: workout.started_at,
      endedAt: workout.ended_at ?? workout.started_at,
      volumeKg,
      completedSets,
      bodyWeightKg: input.bodyWeightKg ?? undefined,
      avgHeartRateBpm: heartRate?.avgBpm,
    }),
    heartRate,
    maxHeartRate: input.maxHeartRate,
  })

  return { model, records }
}

/** Modèle du récap pour une séance déjà enregistrée (partage depuis l'historique). */
export function useStoredWorkoutRecap(workout: WorkoutDetail | WorkoutSummary, enabled: boolean) {
  const { nhost, isAuthenticated } = useAuth()
  const { workouts: history } = useStatsWorkouts('all')
  const bodyWeightKg = useCurrentWeightKg()
  const maxHeartRate = useMaxHeartRate()

  const extrasQuery = useQuery({
    queryKey: ['workouts', workout.id, 'recap-extras'],
    enabled: enabled && isAuthenticated && Boolean(workout.id) && workout.id !== '__draft__',
    queryFn: () => fetchWorkoutRecapExtras(nhost, workout.id),
    staleTime: 60_000,
  })

  return useMemo(
    () =>
      buildRecapFromStoredWorkout({
        workout,
        extras: extrasQuery.data ?? null,
        history,
        bodyWeightKg,
        maxHeartRate,
      }),
    [workout, extrasQuery.data, history, bodyWeightKg, maxHeartRate],
  )
}
