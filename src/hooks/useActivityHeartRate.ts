import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useHeartRateSettings, useMaxHeartRate } from '@/hooks/useHeartRateSettings'
import { activityHeartRate, canReadHeartRate, summarizeHeartRate } from '@/lib/activity/heart-rate'
import { SAVE_ACTIVITY_HEART_RATE } from '@/lib/activity/operations'
import type { WorkoutActivity } from '@/lib/activity/types'
import { graphqlRequest } from '@/lib/graphql/request'
import { readHeartRateSummary } from '@/lib/health/read-heart-rate-summary'
import { useAuth } from '@/lib/nhost/AuthProvider'

/**
 * Cardio de la montre, relu dans Health Connect à l'ouverture du récap tant qu'il manque. Ne fait
 * rien hors Android, ou si la personne n'a pas activé Health Connect.
 */
export function useActivityHeartRate(
  activity: WorkoutActivity,
  workout: { started_at: string; ended_at: string | null },
) {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  const { isPending } = useHeartRateSettings()
  const maxHeartRate = useMaxHeartRate()
  const saved = activityHeartRate(activity)
  const missing = saved === null
  const { workout_id: workoutId } = activity
  const { started_at: startedAt, ended_at: endedAt } = workout

  useEffect(() => {
    if (!missing || isPending || !canReadHeartRate(endedAt, Date.now())) return
    let active = true
    void (async () => {
      const recap = await readHeartRateSummary(startedAt, endedAt)
      const hr = recap && summarizeHeartRate(recap, (Date.parse(endedAt) - Date.parse(startedAt)) / 1_000, maxHeartRate)
      if (!hr || !active) return
      await graphqlRequest(nhost, SAVE_ACTIVITY_HEART_RATE, { workoutId, details: { hr } })
      void queryClient.invalidateQueries({ queryKey: ['workouts', 'activities'] })
    })().catch(() => undefined)
    return () => {
      active = false
    }
  }, [missing, isPending, startedAt, endedAt, workoutId, maxHeartRate, nhost, queryClient])

  return saved
}
