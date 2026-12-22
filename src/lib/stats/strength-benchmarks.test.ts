import { describe, expect, it } from 'vitest'

import { computeTopExerciseByZone } from '@/lib/stats/analytics'
import type { WorkoutSummary } from '@/lib/graphql/operations'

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
  })

  it('retient la meilleure série par 1RM estimé, pas par charge × répétitions', () => {
    const workout: WorkoutSummary = {
      id: 'w1',
      title: 'Pecs',
      started_at: '2026-06-01T10:00:00Z',
      ended_at: '2026-06-01T11:00:00Z',
      workout_exercises: [
        {
          id: 'l1',
          equipment: 'barbell',
          exercise: { id: 'bench', name: 'Bench Press', muscle_group: 'chest', equipment: 'barbell' },
          sets: [
            { set_index: 0, weight_kg: 60, reps: 15, set_type: 'normal', rpe: null },
            { set_index: 1, weight_kg: 100, reps: 5, set_type: 'normal', rpe: null },
            { set_index: 2, weight_kg: 140, reps: 5, set_type: 'warmup', rpe: null },
          ],
        },
      ],
    }

    const chest = computeTopExerciseByZone([workout]).find((zone) => zone.muscle === 'chest')
    expect(chest?.oneRmKg).toBe(116.7)
  })
})
