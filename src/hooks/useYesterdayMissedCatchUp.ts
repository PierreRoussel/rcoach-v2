import { useMemo } from 'react'
import { endOfDay, startOfDay, subDays } from 'date-fns'

import { useScheduledSessions } from '@/hooks/useScheduledSessions'
import { useMyWorkoutsInRange } from '@/hooks/useWorkouts'
import { getYesterdayMissedOccurrences } from '@/lib/schedule/missed-occurrences'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'

export type YesterdayMissedCatchUpResult = {
  scheduleAvailable: boolean
  isLoading: boolean
  missedOccurrences: ScheduleOccurrence[]
  primaryOccurrence: ScheduleOccurrence | null
}

export function useYesterdayMissedCatchUp(): YesterdayMissedCatchUpResult {
  const { data: sessionsResult, isLoading: sessionsLoading } = useScheduledSessions()
  const catchUpWorkoutRange = useMemo(() => {
    const today = startOfDay(new Date())
    const yesterday = subDays(today, 1)
    return { start: yesterday, end: endOfDay(today) }
  }, [])
  const { data: catchUpWorkouts = [], isLoading: workoutsLoading } =
    useMyWorkoutsInRange(catchUpWorkoutRange)

  const scheduleAvailable = sessionsResult?.deployed ?? true
  const missedOccurrences = useMemo(
    () =>
      getYesterdayMissedOccurrences(
        sessionsResult?.sessions ?? [],
        catchUpWorkouts,
      ),
    [sessionsResult?.sessions, catchUpWorkouts],
  )

  return {
    scheduleAvailable,
    isLoading: sessionsLoading || workoutsLoading,
    missedOccurrences,
    primaryOccurrence: missedOccurrences[0] ?? null,
  }
}
