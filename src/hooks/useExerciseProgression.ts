import { useMemo } from 'react'

import { useWeightEntries } from '@/hooks/useWeightEntries'
import type { WorkoutSummary } from '@/lib/graphql/operations'
import {
  collectRepEvidence,
  effortQuestionSet,
  estimateRepCapacity,
  exerciseRepCapacity,
} from '@/lib/stats/bodyweight-capacity'
import { liftsFullBodyweight, metricValue, type ExerciseMetric } from '@/lib/stats/exercise-metric'
import {
  buildExerciseProgression,
  buildExerciseSessions,
  type StatsPeriod,
} from '@/lib/stats/exercise-progression'

/** Max de reps estimé à partir des séries d'une seule séance. */
export type SessionRepEstimate = { date: string; reps: number }

/** Progression et max de reps d'un exercice (mouvement × équipement ; sans équipement : toutes ses lignes). */
export function useExerciseProgression(
  workouts: WorkoutSummary[],
  exerciseId: string,
  period: StatsPeriod,
  equipment: string | null | undefined,
  metric: ExerciseMetric | null,
) {
  const { data: weighIns } = useWeightEntries()
  const sessions = useMemo(
    () => buildExerciseSessions(workouts, { exerciseId, equipment }),
    [equipment, exerciseId, workouts],
  )
  const progression = useMemo(
    () => buildExerciseProgression(sessions, period, metric),
    [metric, period, sessions],
  )
  const bodyweight = useMemo(() => {
    const now = new Date()
    const capacity = exerciseRepCapacity(sessions, weighIns ?? [], now)
    if (!capacity) return null
    const convertAddedLoad = liftsFullBodyweight(sessions.at(-1)!.line.exercise)
    const estimates = progression.sessions.flatMap((session): SessionRepEstimate[] => {
      const result = estimateRepCapacity(
        collectRepEvidence([session], weighIns ?? []),
        new Date(session.date),
        { convertAddedLoad },
      )
      return result.status === 'estimated' ? [{ date: session.date, reps: result.reps }] : []
    })
    return {
      capacity,
      question: effortQuestionSet(capacity, now, convertAddedLoad),
      estimates,
      periodBestReps:
        metricValue('maxReps', progression.sessions.flatMap((session) => session.sets))?.value ?? null,
    }
  }, [progression.sessions, sessions, weighIns])

  return { ...progression, bodyweight }
}
