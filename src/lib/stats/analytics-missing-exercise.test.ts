import { describe, expect, it } from 'vitest'

import { line, workout } from '@/lib/stats/workout-fixture'
import type { WorkoutSummary } from '@/lib/graphql/operations'
import { computeMuscleVolumeStats, computeTopExerciseByZone } from '@/lib/stats/analytics'

const workouts: WorkoutSummary[] = [
  {
    id: 'w1',
    title: 'Push',
    started_at: '2026-01-01T10:00:00.000Z',
    ended_at: '2026-01-01T11:00:00.000Z',
    workout_exercises: [
      {
        id: 'we-deleted',
        exercise: null,
        sets: [{ set_index: 0, weight_kg: 50, reps: 10, set_type: 'normal', rpe: null }],
      },
      {
        id: 'we-bench',
        exercise: {
          id: 'bench',
          name: 'Bench press',
          muscle_group: 'chest',
          equipment: 'barbell',
        },
        sets: [{ set_index: 0, weight_kg: 60, reps: 8, set_type: 'normal', rpe: null }],
      },
    ],
  },
]

describe('analytics with a deleted catalog exercise', () => {
  it('does not throw and ignores the missing exercise in the top list', () => {
    const top = computeTopExerciseByZone(workouts)
    const ids = top.map((entry) => entry.exerciseId)
    expect(ids).toContain('bench')
    expect(ids).not.toContain(undefined)
  })

  it('still computes muscle volume without throwing', () => {
    expect(() => computeMuscleVolumeStats(workouts)).not.toThrow()
  })
})

describe('analytics au poids du corps', () => {
  const session = workout(
    '2026-12-20T10:00:00Z',
    line('Pull Up', [12, [5, 20]]),
    line('Push Up', [20], { exercise: { muscle_group: 'chest' } }),
    line('Plank', [{ duration_seconds: 60 }], { exercise: { muscle_group: 'abs' } }),
  )

  it('la carte musculaire compte les séries sans charge', () => {
    const intensity = Object.fromEntries(
      computeMuscleVolumeStats([session]).map((stat) => [stat.muscle, stat.intensity]),
    )
    expect(intensity.back).toBe(1)
    expect(intensity.chest).toBe(0.5)
    expect(intensity.abs).toBe(0.5)
  })

  it('l’exercice phare donne des reps ou une durée, jamais un 1RM sur le lest', () => {
    const top = computeTopExerciseByZone([session])
    expect(top.find(({ muscle }) => muscle === 'back')).toMatchObject({ oneRmKg: null, maxReps: 12 })
    expect(top.find(({ muscle }) => muscle === 'abs')).toMatchObject({ maxDurationSeconds: 60 })
  })
})
