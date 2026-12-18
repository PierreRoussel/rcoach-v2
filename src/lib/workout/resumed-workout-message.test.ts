import { describe, expect, it } from 'vitest'

import { describeResumedWorkout } from '@/lib/workout/resumed-workout-message'

function exercise(done: number, total: number) {
  return {
    exerciseId: 'e',
    exerciseName: 'Squat',
    sets: Array.from({ length: total }, (_, setIndex) => ({
      setIndex,
      setType: 'normal' as const,
      weightKg: 60,
      reps: 5,
      completedAt: setIndex < done ? '2026-12-18T10:00:00Z' : null,
    })),
  }
}

describe('describeResumedWorkout', () => {
  it('rappelle les séries validées', () => {
    expect(describeResumedWorkout([exercise(2, 3), exercise(1, 3)])).toEqual({
      title: 'Séance reprise',
      description: '3 séries validées sur 6, rien n’est perdu.',
    })
    expect(describeResumedWorkout([exercise(1, 2)]).description).toBe(
      '1 série validée sur 2, rien n’est perdu.',
    )
  })

  it('séance pas encore commencée', () => {
    expect(describeResumedWorkout([exercise(0, 3)]).description).toBe(
      'Rien n’est perdu : reprenez où vous en étiez.',
    )
  })
})
