import type { NhostClient } from '@nhost/nhost-js'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useAuth } from '@/lib/nhost/AuthProvider'
import { useStatsWorkouts } from '@/hooks/useStatsWorkouts'
import { useMaxHeartRate } from '@/hooks/useHeartRateSettings'
import { useCurrentWeightKg } from '@/hooks/useWeightGoal'
import {
  GET_RECENT_WORKOUT_HEART_RATES,
  GET_SHARED_WORKOUT_STORY_EXTRAS,
  GET_WORKOUT_RECAP_EXTRAS,
  type RecentWorkoutHeartRateRow,
  UPSERT_WORKOUT_HEART_RATE,
  type WorkoutDetail,
  type WorkoutRecapExtras,
  type WorkoutSummary,
} from '@/lib/graphql/operations'
import { publicGraphqlRequest } from '@/lib/graphql/public-request'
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
  recentHeartRateRowsToHistory,
  summaryToRecapInput,
  toPgIntArray,
  type SetCompletedAtMap,
} from '@/lib/workout/recap-input'
import {
  buildRecapModel,
  type HeartRateHistoryEntry,
  type RecapModel,
} from '@/lib/workout/recap-metrics'
import { resolveStoredRecapStatus } from '@/lib/workout/recap-history'
import {
  sharedExtrasToRecapExtras,
  toPublicRecapModel,
  type SharedWorkoutStoryExtrasRow,
} from '@/lib/workout/shared-recap'

const FOUR_WEEKS_MS = 28 * 86_400_000

/** FC des séances des 4 semaines avant `startedAt` ; schéma non migré → [] (comparaison masquée). */
export async function fetchRecentWorkoutHeartRates(
  nhost: NhostClient,
  startedAt: string,
): Promise<HeartRateHistoryEntry[]> {
  const before = new Date(startedAt)
  if (Number.isNaN(before.getTime())) {
    return []
  }
  try {
    const data = await graphqlRequest<{ workout_heart_rate: RecentWorkoutHeartRateRow[] }>(
      nhost,
      GET_RECENT_WORKOUT_HEART_RATES,
      {
        since: new Date(before.getTime() - FOUR_WEEKS_MS).toISOString(),
        before: before.toISOString(),
      },
    )
    return recentHeartRateRowsToHistory(data.workout_heart_rate)
  } catch {
    return []
  }
}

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
    /** FC max de référence utilisée pour l'Effort de cette séance (P1-08). */
    referenceMaxBpm?: number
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
        ...(input.referenceMaxBpm ? { reference_max_bpm: Math.round(input.referenceMaxBpm) } : {}),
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
  heartRateHistory?: HeartRateHistoryEntry[]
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
        secondaryMuscleGroups: entry.exercise?.secondary_muscle_groups ?? [],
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
    // P1-08 : la FC max figée à la séance prime sur la FC max actuelle.
    maxHeartRate: heartRow?.reference_max_bpm ?? input.maxHeartRate,
    heartRateHistory: input.heartRateHistory,
  })

  return { model, records }
}

/** Modèle du récap pour une séance déjà enregistrée (partage depuis l'historique). */
export function useStoredWorkoutRecap(workout: WorkoutDetail | WorkoutSummary, enabled: boolean) {
  const { nhost, isAuthenticated } = useAuth()
  const {
    workouts: history,
    isLoadingAll: historyLoading,
    error: historyError,
  } = useStatsWorkouts('all')
  const bodyWeightKg = useCurrentWeightKg()
  const maxHeartRate = useMaxHeartRate()

  const extrasQuery = useQuery({
    queryKey: ['workouts', workout.id, 'recap-extras'],
    enabled: enabled && isAuthenticated && Boolean(workout.id) && workout.id !== '__draft__',
    queryFn: () => fetchWorkoutRecapExtras(nhost, workout.id),
    staleTime: 60_000,
  })

  const heartHistoryQuery = useQuery({
    queryKey: ['workouts', workout.id, 'recap-heart-history'],
    enabled: enabled && isAuthenticated && Boolean(workout.started_at),
    queryFn: () => fetchRecentWorkoutHeartRates(nhost, workout.started_at),
    staleTime: 60_000,
  })

  const built = useMemo(
    () =>
      buildRecapFromStoredWorkout({
        workout,
        extras: extrasQuery.data ?? null,
        history,
        bodyWeightKg,
        maxHeartRate,
        heartRateHistory: heartHistoryQuery.data,
      }),
    [workout, extrasQuery.data, history, bodyWeightKg, maxHeartRate, heartHistoryQuery.data],
  )

  const status = resolveStoredRecapStatus({
    historyLoading: historyLoading || extrasQuery.isLoading,
    historyError,
  })

  return { ...built, status, error: historyError }
}

/** Lecture publique tolérante (token) : schéma non migré → null (story sans FC ni horodatage). */
export async function fetchSharedWorkoutStoryExtras(
  shareToken: string,
): Promise<WorkoutRecapExtras | null> {
  try {
    const data = await publicGraphqlRequest<{ workouts: SharedWorkoutStoryExtrasRow[] }>(
      GET_SHARED_WORKOUT_STORY_EXTRAS,
      { token: shareToken },
    )
    return sharedExtrasToRecapExtras(data.workouts[0])
  } catch {
    return null
  }
}

/** Story data d'une séance partagée, pour un visiteur anonyme (sans historique). */
export function useSharedWorkoutStory(
  workout: WorkoutDetail | null | undefined,
  shareToken: string,
) {
  const extrasQuery = useQuery({
    queryKey: ['workouts', 'shared', shareToken, 'story-extras'],
    enabled: Boolean(shareToken) && Boolean(workout),
    queryFn: () => fetchSharedWorkoutStoryExtras(shareToken),
    staleTime: 60_000,
  })

  const model = useMemo(() => {
    if (!workout) {
      return null
    }
    const { model: built } = buildRecapFromStoredWorkout({
      workout,
      extras: extrasQuery.data ?? null,
      history: [],
    })
    return toPublicRecapModel(built)
  }, [workout, extrasQuery.data])

  return { model, isLoading: extrasQuery.isLoading }
}
