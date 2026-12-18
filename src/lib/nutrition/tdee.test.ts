import { describe, expect, it } from 'vitest'

import { calculateTdee } from './tdee'

const BASE = { age: 30, heightCm: 165, activityLevel: 'sedentary', goal: 'lose' } as const

describe('calculateTdee — garde-fous de la cible', () => {
  it('ne propose jamais moins de 1 200 kcal à une femme', () => {
    const result = calculateTdee({ ...BASE, sex: 'female', weightKg: 50 })
    expect(result.tdee - 500).toBeLessThan(1200)
    expect(result.dailyTarget).toBeGreaterThanOrEqual(1200)
  })

  it('ne propose jamais moins de 1 500 kcal à un homme', () => {
    const result = calculateTdee({ ...BASE, sex: 'male', heightCm: 160, weightKg: 52 })
    expect(result.dailyTarget).toBe(1500)
  })

  it('limite le déficit à 1 % du poids par semaine', () => {
    // 45 kg : déficit max 495 kcal/j au lieu de 500.
    const result = calculateTdee({ ...BASE, sex: 'female', heightCm: 150, weightKg: 45, activityLevel: 'very_active' })
    expect(result.tdee - result.dailyTarget).toBe(495)
  })

  it('déficit standard de 500 kcal au-dessus des bornes', () => {
    const result = calculateTdee({ ...BASE, sex: 'male', heightCm: 180, weightKg: 85, activityLevel: 'moderate' })
    expect(result.tdee - result.dailyTarget).toBe(500)
  })
})
