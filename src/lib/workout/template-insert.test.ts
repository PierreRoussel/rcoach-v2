import { describe, expect, it } from 'vitest'

import { buildTemplateExerciseInsertObjects } from '@/lib/workout/template-insert'

const exercise = {
  exerciseId: 'ex',
  supersetId: null,
  defaultRestSeconds: 90,
  notes: ' coudes serrés ',
  sets: [
    {
      setIndex: 0,
      weightKg: 80,
      reps: 8,
      restSeconds: 90,
      usesGlobalRest: true,
      repsMax: 12,
      tempo: '3110',
      targetPercent1rm: 75,
      isAmrap: true,
      distanceM: null,
    },
  ],
}

describe('buildTemplateExerciseInsertObjects — champs de prescription', () => {
  it('écrit notes et champs de série quand activés', () => {
    const [row] = buildTemplateExerciseInsertObjects('tpl', [exercise], { includePrescriptionFields: true })
    expect(row!.notes).toBe('coudes serrés')
    expect((row!.workout_template_sets as { data: unknown[] }).data[0]).toMatchObject({
      reps_max: 12,
      tempo: '3110',
      target_percent_1rm: 75,
      is_amrap: true,
    })
  })

  it('les omet sur un schéma non déployé', () => {
    const [row] = buildTemplateExerciseInsertObjects('tpl', [exercise])
    expect(row!.notes).toBeUndefined()
    expect((row!.workout_template_sets as { data: Record<string, unknown>[] }).data[0]!.tempo).toBeUndefined()
  })
})
