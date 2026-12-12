import { describe, expect, it } from 'vitest'

import { bumpWeightKg, formatWeightKg } from './demo-math'

describe('bumpWeightKg', () => {
  it('adds the progressive overload step', () => {
    expect(bumpWeightKg(140)).toBe(142.5)
    expect(bumpWeightKg(60, 2.5)).toBe(62.5)
  })
})

describe('formatWeightKg', () => {
  it('formats French decimal weights', () => {
    expect(formatWeightKg(140)).toBe('140')
    expect(formatWeightKg(142.5)).toBe('142,5')
  })
})
