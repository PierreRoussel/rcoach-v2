import { describe, expect, it } from 'vitest'

import {
  ambiguousExerciseIds,
  formatExerciseInstanceLabel,
} from '@/lib/workout/exercise-labels'

describe('formatExerciseInstanceLabel', () => {
  it('sans ambiguïté : nom brut, aucun suffixe', () => {
    expect(formatExerciseInstanceLabel('Dumbbell Squat', 'dumbbell', { disambiguate: false })).toBe(
      'Dumbbell Squat',
    )
  })

  it('ambiguïté : nom canonique + équipement FR', () => {
    expect(formatExerciseInstanceLabel('Dumbbell Squat', 'dumbbell', { disambiguate: true })).toBe(
      'Squat · Haltères',
    )
    expect(formatExerciseInstanceLabel('Squat', 'barbell', { disambiguate: true })).toBe(
      'Squat · Barre',
    )
  })

  it('sans équipement : pas de suffixe', () => {
    expect(formatExerciseInstanceLabel('Squat', null, { disambiguate: true })).toBe('Squat')
  })
})

describe('ambiguousExerciseIds', () => {
  it('retient les ids présents ≥ 2 fois', () => {
    expect(
      ambiguousExerciseIds([
        { exerciseId: 'a' },
        { exercise_id: 'a' },
        { exerciseId: 'b' },
      ]),
    ).toEqual(new Set(['a']))
  })
})
