import { describe, expect, it } from 'vitest'

import { AI_MEAL_PHOTO_MODEL } from '../_shared/anthropic.ts'
import { mealPhotoMaxCost } from './analyze.ts'
import { imageTokens, modelPrice, photoMonthlyBudgetMicroUsd, usageCostMicroUsd } from './cost.ts'

describe('coût des photos', () => {
  it('le modèle utilisé a un tarif, un modèle inconnu est refusé', () => {
    expect(modelPrice(AI_MEAL_PHOTO_MODEL)).toEqual({ input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 })
    expect(() => modelPrice('claude-inconnu')).toThrow(/Tarif inconnu/)
  })

  it('compte les tokens d’image par carrés de 28 px', () => {
    expect(imageTokens(1024, 768)).toBe(1036)
  })

  it('la réservation couvre le pire cas réel', () => {
    const reserved = mealPhotoMaxCost({ image: '', width: 1024, height: 1024, note: 'a'.repeat(300), mealType: 'lunch' })
    const worst = usageCostMicroUsd(AI_MEAL_PHOTO_MODEL, {
      input_tokens: 1_600,
      cache_creation_input_tokens: 3_000,
      output_tokens: 4_000,
    })
    expect(reserved).toBeGreaterThanOrEqual(worst)
    // Et reste sous un demi-centime : le plafond n'est pas immobilisé pour rien.
    expect(reserved).toBeLessThan(5_000)
  })

  it('lit le plafond, 10 $ par défaut, 0 = tout bloquer', () => {
    expect(photoMonthlyBudgetMicroUsd('')).toBe(10_000_000)
    expect(photoMonthlyBudgetMicroUsd('2,5')).toBe(2_500_000)
    expect(photoMonthlyBudgetMicroUsd('0')).toBe(0)
    expect(photoMonthlyBudgetMicroUsd('abc')).toBe(10_000_000)
  })
})
