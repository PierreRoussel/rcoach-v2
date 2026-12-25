import { describe, expect, it } from 'vitest'

import { getSetPerformanceColumnLabels } from '@/components/workout/set-performance-fields'

describe('getSetPerformanceColumnLabels', () => {
  it('labels loaded_timed as kg + durée', () => {
    expect(getSetPerformanceColumnLabels('loaded_timed')).toEqual([
      'kg',
      'durée (s)',
    ])
  })

  it('labels timed as durée only', () => {
    expect(getSetPerformanceColumnLabels('timed')).toEqual(['durée (s)'])
  })

  it('labels weighted as kg + reps', () => {
    expect(getSetPerformanceColumnLabels('weighted')).toEqual(['kg', 'reps'])
  })
})

it('ajoute « + kg » au poids du corps seulement quand le lest est affiché', () => {
  expect(getSetPerformanceColumnLabels('bodyweight')).toEqual(['reps'])
  expect(getSetPerformanceColumnLabels('bodyweight', true)).toEqual(['+ kg', 'reps'])
  expect(getSetPerformanceColumnLabels('band', true)).toEqual(['reps'])
})
