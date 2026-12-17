import { describe, expect, it } from 'vitest'

import { legacyExerciseSlugs } from './public-exercise-catalog'

describe('legacyExerciseSlugs', () => {
  it('keeps resolving the english-name slug once a french name exists', () => {
    expect(
      legacyExerciseSlugs({ id: 'abcd1234-0000-0000-0000-000000000000', name: 'Hanging Leg Raise' }),
    ).toEqual(['hanging-leg-raise', 'hanging-leg-raise-abcd1234'])
  })
})
