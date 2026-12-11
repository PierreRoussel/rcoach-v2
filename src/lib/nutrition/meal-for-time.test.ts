import { describe, expect, it } from 'vitest'

import { getMealTypeForHour, getMealTypeForNow } from '@/lib/nutrition/meal-for-time'

describe('getMealTypeForHour', () => {
  it('maps morning hours to breakfast', () => {
    expect(getMealTypeForHour(0)).toBe('breakfast')
    expect(getMealTypeForHour(7)).toBe('breakfast')
    expect(getMealTypeForHour(10)).toBe('breakfast')
  })

  it('maps around noon to lunch', () => {
    expect(getMealTypeForHour(11)).toBe('lunch')
    expect(getMealTypeForHour(12)).toBe('lunch')
    expect(getMealTypeForHour(13)).toBe('lunch')
  })

  it('maps afternoon to snack', () => {
    expect(getMealTypeForHour(14)).toBe('snack')
    expect(getMealTypeForHour(16)).toBe('snack')
  })

  it('maps evening to dinner', () => {
    expect(getMealTypeForHour(17)).toBe('dinner')
    expect(getMealTypeForHour(20)).toBe('dinner')
    expect(getMealTypeForHour(23)).toBe('dinner')
  })
})

describe('getMealTypeForNow', () => {
  it('uses the provided date hour', () => {
    expect(getMealTypeForNow(new Date(2026, 5, 1, 8, 30))).toBe('breakfast')
    expect(getMealTypeForNow(new Date(2026, 5, 1, 12, 15))).toBe('lunch')
    expect(getMealTypeForNow(new Date(2026, 5, 1, 15, 0))).toBe('snack')
    expect(getMealTypeForNow(new Date(2026, 5, 1, 19, 45))).toBe('dinner')
  })
})
