import { describe, expect, it } from 'vitest'

import { formatSetPerformanceSummary } from '@/lib/workout/format-set-performance'
import {
  buildExerciseSetHistoryFromWorkouts,
  buildTemplateSetHistory,
  getLastSetSummary,
  historyLineKeys,
  pickLastMatchingWorkout,
  workoutMatchesTemplate,
  type HistoricalWorkout,
} from '@/lib/workout/template-set-history'

describe('formatSetPerformanceSummary', () => {
  it('formats reps x weight with rpe', () => {
    expect(
      formatSetPerformanceSummary({ reps: 5, weight_kg: 54, rpe: 7.5 }),
    ).toBe('5x54kg @7.5')
  })

  it('omits rpe when disabled', () => {
    expect(
      formatSetPerformanceSummary(
        { reps: 5, weight_kg: 54, rpe: 7.5 },
        { includeRpe: false },
      ),
    ).toBe('5x54kg')
  })

  it('shows reps for bodyweight sets without meaningful load', () => {
    expect(formatSetPerformanceSummary({ reps: 10, weight_kg: null })).toBe('10 reps')
    expect(formatSetPerformanceSummary({ reps: 10, weight_kg: 0 })).toBe('10 reps')
    expect(
      formatSetPerformanceSummary({ reps: 8, weight_kg: 0, rpe: 7 }),
    ).toBe('8 reps @7')
  })
})

describe('pickLastMatchingWorkout', () => {
  const templateExerciseIds = [{ exerciseId: 'ex-a' }, { exerciseId: 'ex-b' }]

  it('prefers workouts linked by template id', () => {
    const workouts: HistoricalWorkout[] = [
      {
        workout_template_id: null,
        started_at: '2026-06-10T10:00:00Z',
        workout_exercises: [
          { exercise_id: 'ex-a', sets: [] },
          { exercise_id: 'ex-b', sets: [] },
        ],
      },
      {
        workout_template_id: 'tpl-1',
        started_at: '2026-06-09T10:00:00Z',
        workout_exercises: [{ exercise_id: 'ex-a', sets: [] }],
      },
    ]

    expect(
      pickLastMatchingWorkout(workouts, 'tpl-1', templateExerciseIds)?.started_at,
    ).toBe('2026-06-09T10:00:00Z')
  })

  it('falls back to structural match for legacy workouts', () => {
    const workouts: HistoricalWorkout[] = [
      {
        workout_template_id: null,
        started_at: '2026-06-10T10:00:00Z',
        workout_exercises: [
          { exercise_id: 'ex-a', sets: [] },
          { exercise_id: 'ex-b', sets: [] },
        ],
      },
    ]

    expect(
      pickLastMatchingWorkout(workouts, 'tpl-1', templateExerciseIds)?.started_at,
    ).toBe('2026-06-10T10:00:00Z')
  })
})

describe('buildTemplateSetHistory', () => {
  it('indexes summaries by exercise and set index', () => {
    const history = buildTemplateSetHistory({
      started_at: '2026-06-10T10:00:00Z',
      workout_exercises: [
        {
          exercise_id: 'ex-a',
          sets: [{ set_index: 0, weight_kg: 54, reps: 5, rpe: 7.5 }],
        },
      ],
    })

    const [key] = historyLineKeys([{ exerciseId: 'ex-a' }])
    expect(getLastSetSummary(history, key, 0)).toBe('5x54kg @7.5')
  })

  it('keeps barbell and dumbbell hints apart in the same session', () => {
    const history = buildTemplateSetHistory({
      started_at: '2026-06-10T10:00:00Z',
      workout_exercises: [
        {
          exercise_id: 'squat',
          equipment: 'barbell',
          sets: [{ set_index: 0, weight_kg: 100, reps: 5 }],
        },
        {
          exercise_id: 'squat',
          equipment: 'dumbbell',
          sets: [{ set_index: 0, weight_kg: 30, reps: 10 }],
        },
      ],
    })
    const keys = historyLineKeys([
      { exerciseId: 'squat', equipment: 'dumbbell' },
      { exerciseId: 'squat', equipment: 'barbell' },
    ])

    expect(getLastSetSummary(history, keys[0], 0)).toBe('10x30kg')
    expect(getLastSetSummary(history, keys[1], 0)).toBe('5x100kg')
  })

  it('distinguishes two identical lines by rank', () => {
    const history = buildTemplateSetHistory({
      started_at: '2026-06-10T10:00:00Z',
      workout_exercises: [
        { exercise_id: 'squat', equipment: 'barbell', sets: [{ set_index: 0, weight_kg: 100, reps: 5 }] },
        { exercise_id: 'squat', equipment: 'barbell', sets: [{ set_index: 0, weight_kg: 80, reps: 8 }] },
      ],
    })
    const keys = historyLineKeys([
      { exerciseId: 'squat', equipment: 'barbell' },
      { exerciseId: 'squat', equipment: 'barbell' },
    ])

    expect(getLastSetSummary(history, keys[0], 0)).toBe('5x100kg')
    expect(getLastSetSummary(history, keys[1], 0)).toBe('8x80kg')
  })
})

describe('workoutMatchesTemplate', () => {
  it('compares the line equipment when both sides carry it', () => {
    const workout: HistoricalWorkout = {
      workout_template_id: null,
      started_at: '2026-06-10T10:00:00Z',
      workout_exercises: [{ exercise_id: 'squat', equipment: 'barbell', sets: [] }],
    }

    expect(workoutMatchesTemplate(workout, [{ exerciseId: 'squat', equipment: 'dumbbell' }])).toBe(
      false,
    )
    expect(workoutMatchesTemplate(workout, [{ exerciseId: 'squat', equipment: 'barbell' }])).toBe(
      true,
    )
    expect(workoutMatchesTemplate(workout, [{ exerciseId: 'squat' }])).toBe(true)
  })
})

describe('buildExerciseSetHistoryFromWorkouts', () => {
  it('reads the last performance per instance for a free session', () => {
    const history = buildExerciseSetHistoryFromWorkouts(
      [
        { exerciseId: 'squat', equipment: 'barbell' },
        { exerciseId: 'squat', equipment: 'dumbbell' },
      ],
      [
        {
          started_at: '2026-06-12T10:00:00Z',
          workout_exercises: [
            {
              equipment: 'dumbbell',
              exercise: { id: 'squat', equipment: 'barbell' },
              sets: [{ set_index: 0, weight_kg: 24, reps: 12 }],
            },
          ],
        },
        {
          started_at: '2026-06-10T10:00:00Z',
          workout_exercises: [
            {
              equipment: null,
              exercise: { id: 'squat', equipment: 'barbell' },
              sets: [{ set_index: 0, weight_kg: 100, reps: 5 }],
            },
          ],
        },
      ],
    )
    const keys = historyLineKeys([
      { exerciseId: 'squat', equipment: 'barbell' },
      { exerciseId: 'squat', equipment: 'dumbbell' },
    ])

    expect(getLastSetSummary(history, keys[0], 0)).toBe('5x100kg')
    expect(getLastSetSummary(history, keys[1], 0)).toBe('12x24kg')
  })
})
