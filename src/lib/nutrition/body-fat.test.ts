import { describe, expect, it } from 'vitest'

import {
  calculateBmi,
  calculateBodyFatPercentDeurenberg,
  clampBodyFatPercent,
  formatBodyFatPercent,
} from '@/lib/nutrition/body-fat'

describe('body-fat Deurenberg', () => {
  const base = {
    age: 30,
    heightCm: 180,
    weightKg: 80,
  }

  it('computes BMI from height and weight', () => {
    expect(calculateBmi(80, 180)).toBeCloseTo(24.69, 2)
    expect(calculateBmi(0, 180)).toBeNaN()
    expect(calculateBmi(80, 0)).toBeNaN()
  })

  it('estimates lower fat % for men than women at same anthropometry', () => {
    const male = calculateBodyFatPercentDeurenberg({ ...base, sex: 'male' })
    const female = calculateBodyFatPercentDeurenberg({ ...base, sex: 'female' })
    expect(male).toBeCloseTo(20.33, 1)
    expect(female).toBeCloseTo(31.13, 1)
    expect(male).toBeLessThan(female)
  })

  it('clamps extreme raw values for display', () => {
    expect(clampBodyFatPercent(-5)).toBe(2)
    expect(clampBodyFatPercent(120)).toBe(75)
    expect(clampBodyFatPercent(Number.NaN)).toBeNull()
  })

  it('formats percent with French spacing', () => {
    expect(formatBodyFatPercent(20.4)).toBe('20 %')
    expect(formatBodyFatPercent(Number.NaN)).toBeNull()
  })
})