import { describe, expect, it } from 'vitest'

import { computeBmrRounded, computeMaintenanceTdee } from '@/lib/marketing/calculators'

describe('marketing calculators', () => {
  const anthropometry = {
    sex: 'male' as const,
    age: 30,
    heightCm: 180,
    weightKg: 80,
  }

  it('matches in-app BMR rounding', () => {
    expect(computeBmrRounded(anthropometry)).toBe(1780)
  })

  it('returns maintenance TDEE without goal deficit', () => {
    const { bmr, tdee } = computeMaintenanceTdee({
      ...anthropometry,
      activityLevel: 'moderate',
    })
    expect(bmr).toBe(1780)
    expect(tdee).toBe(Math.round(1780 * 1.55))
  })
})