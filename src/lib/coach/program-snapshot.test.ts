import { describe, expect, it } from 'vitest'

import {
  buildProgramTemplateSnapshot,
  snapshotToTemplateDraft,
} from '@/lib/coach/program-snapshot'
import type { WorkoutTemplate } from '@/lib/graphql/operations'

describe('program-snapshot', () => {
  it('round-trips template structure for draft conversion', () => {
    const template: WorkoutTemplate = {
      id: 'tpl-1',
      name: 'Pull',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      default_rest_seconds: 90,
      workout_template_exercises: [
        {
          id: 'line-1',
          sort_order: 0,
          exercise_id: 'ex-1',
          exercise: {
            id: 'ex-1',
            name: 'Row',
            muscle_group: 'back',
            equipment: 'Barbell',
            is_public: true,
          },
          workout_template_sets: [
            {
              set_index: 0,
              weight_kg: 60,
              reps: 10,
              rest_seconds: 90,
              target_rpe: 7.5,
            },
          ],
        },
      ],
    }

    const snapshot = buildProgramTemplateSnapshot(template)
    const draft = snapshotToTemplateDraft(snapshot)

    expect(draft.exercises).toHaveLength(1)
    expect(draft.exercises[0]?.sets[0]).toMatchObject({
      weightKg: 60,
      reps: 10,
    })
    expect(snapshot.exercises[0]?.sets[0]?.targetRpe).toBe(7.5)
  })
})