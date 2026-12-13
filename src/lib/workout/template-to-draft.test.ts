import { describe, expect, it } from 'vitest'

import { templateToDraft } from '@/hooks/useWorkoutTemplates'
import type { WorkoutTemplate } from '@/lib/graphql/operations'

function makeTemplate(
  overrides?: Partial<WorkoutTemplate>,
): WorkoutTemplate {
  return {
    id: 'tpl-1',
    name: 'Push',
    created_at: '2026-06-10T16:00:00.000Z',
    updated_at: '2026-06-10T16:00:00.000Z',
    default_rest_seconds: 90,
    workout_template_exercises: [
      {
        id: 'te-1',
        sort_order: 0,
        exercise_id: 'ex-1',
        exercise: {
          id: 'ex-1',
          name: 'Bench Press',
          name_fr: 'Développé couché',
          muscle_group: 'Chest',
          equipment: 'Barbell',
          is_public: true,
        },
        workout_template_sets: [
          {
            set_index: 0,
            weight_kg: 80,
            reps: 10,
            rest_seconds: 90,
          },
        ],
      },
    ],
    ...overrides,
  }
}

describe('templateToDraft', () => {
  it('maps exercises with a visible catalog relation', () => {
    const draft = templateToDraft(makeTemplate())

    expect(draft.exercises).toHaveLength(1)
    expect(draft.exercises[0]?.exerciseId).toBe('ex-1')
    expect(draft.exercises[0]?.exerciseName).toBe('Bench Press')
  })

  it('does not throw when a shared-import line has a hidden private exercise', () => {
    const draft = templateToDraft(
      makeTemplate({
        workout_template_exercises: [
          {
            id: 'te-hidden',
            sort_order: 0,
            exercise_id: 'ex-private',
            exercise: null,
            workout_template_sets: [
              {
                set_index: 0,
                weight_kg: 40,
                reps: 8,
                rest_seconds: 90,
              },
            ],
          },
          {
            id: 'te-ok',
            sort_order: 1,
            exercise_id: 'ex-2',
            exercise: {
              id: 'ex-2',
              name: 'Row',
              muscle_group: 'Back',
              equipment: 'Barbell',
              is_public: true,
            },
            workout_template_sets: [],
          },
        ],
      }),
    )

    expect(draft.exercises).toHaveLength(2)
    expect(draft.exercises[0]).toMatchObject({
      exerciseId: 'ex-private',
      exerciseName: 'Exercice',
      sets: [{ setIndex: 0, weightKg: 40, reps: 8 }],
    })
    expect(draft.exercises[1]?.exerciseId).toBe('ex-2')
  })

  it('skips lines that have neither exercise relation nor exercise_id', () => {
    const draft = templateToDraft(
      makeTemplate({
        workout_template_exercises: [
          {
            id: 'te-empty',
            sort_order: 0,
            exercise: null,
            workout_template_sets: [],
          },
        ],
      }),
    )

    expect(draft.exercises).toEqual([])
  })
})
