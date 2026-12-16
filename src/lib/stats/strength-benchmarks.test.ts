import { describe, expect, it } from 'vitest'

import { computeTopExerciseByZone } from '@/lib/stats/analytics'
import {
  findStrengthBenchmark,
  getStrengthPercentile,
  isBenchmarkEquipmentCompatible,
} from '@/lib/stats/strength-benchmarks'
import type { WorkoutSummary } from '@/lib/graphql/operations'

describe('repère de force selon l’équipement', () => {
  it('applique le repère squat à la barre seulement', () => {
    const squat = findStrengthBenchmark('Squat')!

    expect(isBenchmarkEquipmentCompatible(squat, 'Squat', 'barbell')).toBe(true)
    expect(isBenchmarkEquipmentCompatible(squat, 'Squat', 'dumbbell')).toBe(false)
    expect(isBenchmarkEquipmentCompatible(squat, 'Leg Press', 'machine')).toBe(true)
    expect(isBenchmarkEquipmentCompatible(squat, 'Leg Press', 'barbell')).toBe(false)
  })

  it('replie sur le repère muscle pour un squat haltères', () => {
    const barbell = getStrengthPercentile('Squat', 'legs', 30, 10, 'barbell')
    const dumbbell = getStrengthPercentile('Squat', 'legs', 30, 10, 'dumbbell')

    expect(barbell?.isEstimated).toBe(false)
    expect(dumbbell?.isEstimated).toBe(true)
  })

  it('ne restreint pas les autres repères', () => {
    const curl = findStrengthBenchmark('Curl')!
    expect(isBenchmarkEquipmentCompatible(curl, 'Curl', 'dumbbell')).toBe(true)
  })
})

describe('top par zone par instance', () => {
  it('sépare Squat barre et Squat haltères et garde l’équipement du top', () => {
    const workout: WorkoutSummary = {
      id: 'w1',
      title: 'Jambes',
      started_at: '2026-06-01T10:00:00Z',
      ended_at: '2026-06-01T11:00:00Z',
      workout_exercises: [
        {
          id: 'l1',
          equipment: 'barbell',
          exercise: { id: 'squat', name: 'Squat', muscle_group: 'legs', equipment: 'barbell' },
          sets: [{ set_index: 0, weight_kg: 100, reps: 5, set_type: 'normal', rpe: null }],
        },
        {
          id: 'l2',
          equipment: 'dumbbell',
          exercise: { id: 'squat', name: 'Squat', muscle_group: 'legs', equipment: 'barbell' },
          sets: [
            { set_index: 0, weight_kg: 20, reps: 10, set_type: 'normal', rpe: null },
            { set_index: 1, weight_kg: 20, reps: 10, set_type: 'normal', rpe: null },
          ],
        },
      ],
    }

    const legs = computeTopExerciseByZone([workout]).find((zone) => zone.muscle === 'legs')

    expect(legs?.equipment).toBe('dumbbell')
    expect(legs?.sets).toBe(2)
    expect(legs?.strength?.isEstimated).toBe(true)
  })
})
