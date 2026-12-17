import { useMemo } from 'react'

import { useAssignedCoachPrograms, useCoachProgramProgress } from '@/hooks/useCoachPrograms'
import { coachProgramOccurrences } from '@/lib/schedule/coach-plan-occurrences'

/** Occurrences du plan coach non réalisées dans l'intervalle (audit P1-04). */
export function useCoachPlanOccurrences(rangeStart: Date, rangeEnd: Date) {
  const { data: programs } = useAssignedCoachPrograms()
  const programIds = useMemo(() => (programs ?? []).map((program) => program.id), [programs])
  const { data: progress } = useCoachProgramProgress(programIds)
  const startKey = rangeStart.getTime()
  const endKey = rangeEnd.getTime()

  return useMemo(() => {
    const done = new Set(
      (progress ?? [])
        .map((workout) => workout.program_session_id)
        .filter((id): id is string => Boolean(id)),
    )
    return coachProgramOccurrences(programs ?? [], new Date(startKey), new Date(endKey), done)
  }, [programs, progress, startKey, endKey])
}
