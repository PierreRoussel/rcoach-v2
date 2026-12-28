import { describe, expect, it } from 'vitest'

import { prescriptionToPlannedLine, toPrescriptionSetInputs } from '@/lib/coach/prescription-sets'

const line = prescriptionToPlannedLine({
  id: 'line',
  sort_order: 0,
  exercise_id: 'bench',
  equipment: 'barbell',
  exercise: { id: 'bench', name: 'Bench press', name_fr: 'Développé couché', equipment: 'dumbbell' },
  coach_prescription_sets: [
    { set_index: 1, set_type: 'normal', weight_kg: 80, reps: 8, rest_seconds: 120, target_rpe: 8.5 },
    { set_index: 0, set_type: 'warmup', weight_kg: 40, reps: 10, rest_seconds: 60 },
  ],
})

describe('séries de prescription', () => {
  it('passe dans l’éditeur, triées, avec l’appareil de la ligne', () => {
    expect(line).toMatchObject({ exerciseName: 'Développé couché', equipment: 'barbell' })
    expect(line.sets.map((set) => set.setType)).toEqual(['warmup', 'normal'])
  })

  it('revient en base sans perdre repos ni RPE, index recalculés', () => {
    expect(toPrescriptionSetInputs('line', line.sets.slice(1))).toEqual([
      {
        prescription_exercise_id: 'line',
        set_index: 0,
        set_type: 'normal',
        weight_kg: 80,
        reps: 8,
        rest_seconds: 120,
        target_rpe: 8.5,
      },
    ])
  })
})
