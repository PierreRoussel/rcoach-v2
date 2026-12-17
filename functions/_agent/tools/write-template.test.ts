import { describe, expect, it } from 'vitest'

import { BoundsError } from '../bounds.ts'
import { buildTemplateInsertObject, parseTemplateArgs } from './write-template.ts'

describe('create_or_update_template (P1-09)', () => {
  it('construit un modèle EMOM coach avec lignes et séries complètes en une mutation', () => {
    const input = parseTemplateArgs({
      name: ' EMOM jambes ',
      scope: 'coach',
      session_mode: 'emom',
      emom_interval_seconds: 60,
      emom_total_minutes: 10,
      exercises: [
        {
          exercise_id: 'ex-1',
          emom_group_id: 1,
          equipment: 'kettlebell',
          tracking_mode: 'weighted',
          notes: 'Dos droit',
          sets: [{ reps: 10, weight_kg: 24, set_type: 'warmup', tempo: '3110', target_rpe: 7 }],
        },
        { exercise_id: 'ex-2', superset_id: 2, sets: [{ duration_seconds: 30, is_amrap: true }] },
      ],
    })
    const object = buildTemplateInsertObject(input)
    expect(object).toMatchObject({
      name: 'EMOM jambes',
      scope: 'coach',
      session_mode: 'emom',
      emom_interval_seconds: 60,
      emom_total_minutes: 10,
    })
    const [first, second] = object.workout_template_exercises.data
    expect(first).toMatchObject({
      exercise_id: 'ex-1',
      sort_order: 0,
      emom_group_id: 1,
      equipment: 'kettlebell',
      tracking_mode: 'weighted',
      notes: 'Dos droit',
      workout_template_sets: {
        data: [{ set_index: 0, reps: 10, weight_kg: 24, set_type: 'warmup', tempo: '3110', target_rpe: 7 }],
      },
    })
    expect(second).toMatchObject({ superset_id: 2, workout_template_sets: { data: [{ set_type: 'normal', is_amrap: true }] } })
    expect(second).not.toHaveProperty('equipment')
  })

  it('circuit personnel par défaut, sans paramètres EMOM', () => {
    const input = parseTemplateArgs({ name: 'A', exercises: [{ exercise_id: 'x' }] })
    expect(input).toMatchObject({ scope: 'personal', session_mode: 'circuit', emom_interval_seconds: null, default_rest_seconds: 90 })
  })

  it('refuse les valeurs hors modèle', () => {
    expect(() => parseTemplateArgs({ name: 'A', scope: 'admin', exercises: [{ exercise_id: 'x' }] })).toThrow(BoundsError)
    expect(() =>
      parseTemplateArgs({ name: 'A', exercises: [{ exercise_id: 'x', tracking_mode: 'flying' }] }),
    ).toThrow(BoundsError)
    expect(() =>
      parseTemplateArgs({ name: 'A', exercises: [{ exercise_id: 'x', sets: [{ reps: -1 }] }] }),
    ).toThrow(BoundsError)
    expect(() =>
      parseTemplateArgs({ name: 'A', exercises: [{ exercise_id: 'x', sets: [{ tempo: 'abcd' }] }] }),
    ).toThrow(BoundsError)
  })
})
