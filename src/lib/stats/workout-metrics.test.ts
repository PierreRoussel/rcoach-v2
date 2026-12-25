import { describe, expect, it } from 'vitest'

import type { WorkoutSummary } from '@/lib/graphql/operations'
import { detectWorkoutPersonalRecords } from '@/lib/stats/personal-records'
import {
  countWorkoutPersonalRecords,
  draftToWorkoutSummary,
  estimateWorkoutCalories,
  formatWorkoutCalories,
  formatWorkoutFatEquivalent,
  estimateFatGramsFromCalories,
} from '@/lib/stats/workout-metrics'

function buildWorkout(
  id: string,
  startedAt: string,
  exercises: Array<{
    exerciseId: string
    exerciseName: string
    sets: Array<{ weight: number; reps: number; setType?: string }>
  }>,
): WorkoutSummary {
  return {
    id,
    title: 'Test',
    started_at: startedAt,
    ended_at: startedAt,
    workout_exercises: exercises.map((exercise, index) => ({
      id: `we-${id}-${index}`,
      exercise: {
        id: exercise.exerciseId,
        name: exercise.exerciseName,
        muscle_group: null,
        equipment: null,
      },
      sets: exercise.sets.map((set, setIndex) => ({
        set_index: setIndex,
        weight_kg: set.weight,
        reps: set.reps,
        set_type: set.setType ?? 'normal',
        rpe: null,
      })),
    })),
  }
}

describe('detectWorkoutPersonalRecords', () => {
  it('returns all exercises as records when there is no history', () => {
    const workout = buildWorkout('w1', '2026-06-20T10:00:00.000Z', [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Squat',
        sets: [{ weight: 100, reps: 5 }],
      },
      {
        exerciseId: 'ex-2',
        exerciseName: 'Bench',
        sets: [{ weight: 80, reps: 8 }],
      },
    ])

    const records = detectWorkoutPersonalRecords(workout, [])

    expect(records).toHaveLength(2)
    expect(records[0]).toMatchObject({
      exerciseName: 'Squat',
      weightKg: 100,
      reps: 5,
      kinds: expect.arrayContaining(['volume', 'oneRm']),
    })
  })

  it('returns no records when performance does not beat history', () => {
    const historical = buildWorkout('w0', '2026-06-19T10:00:00.000Z', [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Squat',
        sets: [{ weight: 100, reps: 5 }],
      },
    ])
    const current = buildWorkout('w1', '2026-06-20T10:00:00.000Z', [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Squat',
        sets: [{ weight: 90, reps: 5 }],
      },
    ])

    expect(detectWorkoutPersonalRecords(current, [historical])).toEqual([])
    expect(countWorkoutPersonalRecords(current, [historical])).toBe(0)
  })

  it('detects a volume record without a 1RM record', () => {
    const historical = buildWorkout('w0', '2026-06-19T10:00:00.000Z', [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Curl',
        sets: [{ weight: 20, reps: 3 }],
      },
    ])
    const current = buildWorkout('w1', '2026-06-20T10:00:00.000Z', [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Curl',
        sets: [{ weight: 15, reps: 12 }],
      },
    ])

    const records = detectWorkoutPersonalRecords(current, [historical])

    expect(records).toHaveLength(1)
    expect(records[0]?.kinds).toEqual(['volume'])
  })

  it('keeps the best record per exercise for display', () => {
    const workout = buildWorkout('w1', '2026-06-20T10:00:00.000Z', [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Squat',
        sets: [
          { weight: 80, reps: 10 },
          { weight: 100, reps: 5 },
        ],
      },
    ])

    const records = detectWorkoutPersonalRecords(workout, [])

    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ weightKg: 100, reps: 5 })
    expect(countWorkoutPersonalRecords(workout, [])).toBe(2)
  })

  it('ignores workout rows whose exercise relation was deleted', () => {
    const workout = buildWorkout('w1', '2026-06-20T10:00:00.000Z', [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Squat',
        sets: [{ weight: 100, reps: 5 }],
      },
    ])
    workout.workout_exercises[0]!.exercise = null

    expect(detectWorkoutPersonalRecords(workout, [])).toHaveLength(1)
    expect(detectWorkoutPersonalRecords(workout, [])[0]?.exerciseName).toBe(
      'Exercice supprimé',
    )
    expect(countWorkoutPersonalRecords(workout, [])).toBe(1)
  })
})

describe('draftToWorkoutSummary', () => {
  it('maps draft exercises to workout summary shape', () => {
    const summary = draftToWorkoutSummary(
      {
        title: 'Push',
        startedAt: '2026-06-20T10:00:00.000Z',
        exercises: [
          {
            exerciseId: 'ex-1',
            exerciseName: 'Bench',
            sets: [
              {
                setIndex: 0,
                setType: 'normal',
                weightKg: 60,
                reps: 10,
                completedAt: '2026-06-20T10:30:00.000Z',
              },
            ],
          },
        ],
      },
      '2026-06-20T11:00:00.000Z',
    )

    expect(summary.title).toBe('Push')
    expect(summary.workout_exercises[0]?.sets[0]).toMatchObject({
      weight_kg: 60,
      reps: 10,
      set_type: 'normal',
    })
  })
})

describe('records par instance (même mouvement, plusieurs équipements)', () => {
  function lineWorkout(
    id: string,
    startedAt: string,
    lines: Array<{ equipment: string | null; weight: number; reps: number }>,
  ): WorkoutSummary {
    return {
      id,
      title: 'Jambes',
      started_at: startedAt,
      ended_at: startedAt,
      workout_exercises: lines.map((line, index) => ({
        id: `${id}-${index}`,
        equipment: line.equipment,
        exercise: { id: 'squat', name: 'Squat', muscle_group: null, equipment: 'barbell' },
        sets: [{ set_index: 0, weight_kg: line.weight, reps: line.reps, set_type: 'normal', rpe: null }],
      })),
    }
  }

  it('détecte deux records distincts barre / haltères dans la même séance', () => {
    const history = lineWorkout('h1', '2026-06-01T10:00:00.000Z', [
      { equipment: 'barbell', weight: 100, reps: 5 },
      { equipment: 'dumbbell', weight: 20, reps: 10 },
    ])
    const current = lineWorkout('c1', '2026-06-08T10:00:00.000Z', [
      { equipment: 'barbell', weight: 105, reps: 5 },
      { equipment: 'dumbbell', weight: 24, reps: 10 },
    ])

    const records = detectWorkoutPersonalRecords(current, [history])

    expect(records.map((record) => record.equipment).sort()).toEqual(['barbell', 'dumbbell'])
  })

  it("ne crée pas de faux record depuis un brouillon (équipement de ligne conservé)", () => {
    const history = lineWorkout('h1', '2026-06-01T10:00:00.000Z', [
      { equipment: 'barbell', weight: 140, reps: 5 },
    ])
    const summary = draftToWorkoutSummary(
      {
        title: 'Jambes',
        startedAt: '2026-06-08T10:00:00.000Z',
        exercises: [
          {
            exerciseId: 'squat',
            exerciseName: 'Squat',
            equipment: 'barbell',
            sets: [
              { setIndex: 0, setType: 'normal', weightKg: 100, reps: 5, completedAt: 'x' },
            ],
          },
        ],
      },
      '2026-06-08T11:00:00.000Z',
    )

    expect(summary.workout_exercises[0]?.equipment).toBe('barbell')
    expect(detectWorkoutPersonalRecords(summary, [history])).toEqual([])
  })

  it("un 1RM haltères ne bat pas l'historique barre (instances séparées)", () => {
    const history = lineWorkout('h1', '2026-06-01T10:00:00.000Z', [
      { equipment: 'dumbbell', weight: 30, reps: 10 },
    ])
    const current = lineWorkout('c1', '2026-06-08T10:00:00.000Z', [
      { equipment: 'dumbbell', weight: 28, reps: 10 },
    ])

    expect(detectWorkoutPersonalRecords(current, [history])).toEqual([])
  })
})

describe('estimateWorkoutCalories', () => {
  it('estimates calories from duration and body weight', () => {
    const kcal = estimateWorkoutCalories({
      startedAt: '2026-06-20T10:00:00.000Z',
      endedAt: '2026-06-20T11:00:00.000Z',
      volumeKg: 3000,
      completedSets: 12,
      bodyWeightKg: 75,
    })

    expect(kcal).toBeGreaterThan(150)
    expect(kcal).toBeLessThan(350)
  })

  it('uses a default body weight when none is provided', () => {
    const withWeight = estimateWorkoutCalories({
      startedAt: '2026-06-20T10:00:00.000Z',
      endedAt: '2026-06-20T10:45:00.000Z',
      volumeKg: 1500,
      completedSets: 8,
      bodyWeightKg: 70,
    })
    const fallback = estimateWorkoutCalories({
      startedAt: '2026-06-20T10:00:00.000Z',
      endedAt: '2026-06-20T10:45:00.000Z',
      volumeKg: 1500,
      completedSets: 8,
    })

    expect(fallback).toBe(withWeight)
  })

  it('formats calories for display', () => {
    expect(formatWorkoutCalories(312)).toBe('312 kcal')
  })

  it('converts workout calories to fat oxidized during the session', () => {
    expect(estimateFatGramsFromCalories(900)).toBe(35)
    expect(formatWorkoutFatEquivalent(257)).toBe('10 g')
  })
})
