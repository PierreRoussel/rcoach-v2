import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import { useMaxHeartRate } from '@/hooks/useHeartRateSettings'
import { saveWorkoutHeartRate } from '@/hooks/useWorkoutRecap'
import { UPDATE_WORKOUT_TIMES } from '@/lib/group-class/operations'
import { measuredPerMinute } from '@/lib/group-class/heart-rate-sync'
import { graphqlRequest } from '@/lib/graphql/request'
import { readHeartRateSummary } from '@/lib/health/read-heart-rate-summary'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { zoneMinutesFromPerMinute } from '@/lib/workout/recap-metrics'

type WorkoutSpan = { id: string; started_at: string; ended_at: string }

/** Relit la montre sur la durée d'un cours. `false` : rien n'est encore arrivé. */
export function useReadClassHeartRate() {
  const { nhost } = useAuth()
  const maxHeartRate = useMaxHeartRate()
  return useCallback(
    async (workout: WorkoutSpan): Promise<boolean> => {
      const summary = await readHeartRateSummary(workout.started_at, workout.ended_at)
      if (!summary) return false
      const seconds = (Date.parse(workout.ended_at) - Date.parse(workout.started_at)) / 1000
      const perMinute = measuredPerMinute(summary.samples, seconds)
      await saveWorkoutHeartRate(nhost, {
        workoutId: workout.id,
        perMinute,
        zoneMinutes: zoneMinutesFromPerMinute(perMinute, maxHeartRate),
        avgBpm: summary.avgBpm,
        maxBpm: summary.maxBpm,
        referenceMaxBpm: maxHeartRate,
      })
      return true
    },
    [nhost, maxHeartRate],
  )
}

/** Horaires réels d'une séance de cours : le cardio est relu sur la nouvelle durée. */
export function useAdjustWorkoutTimes() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  const readHeartRate = useReadClassHeartRate()
  return useMutation({
    mutationFn: async (workout: WorkoutSpan) => {
      await graphqlRequest(nhost, UPDATE_WORKOUT_TIMES, {
        id: workout.id,
        startedAt: workout.started_at,
        endedAt: workout.ended_at,
      })
      await readHeartRate(workout).catch(() => false)
    },
    onSettled: async () => {
      void queryClient.invalidateQueries({ queryKey: ['group-classes'] })
      await queryClient.invalidateQueries({ queryKey: ['workouts'] })
    },
  })
}
