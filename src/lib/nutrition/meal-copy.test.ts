import { describe, expect, it } from 'vitest'

import {
  buildMealEntryInsertObject,
  formatMealCopySummary,
  formatMealCopyToast,
  summarizeMealCopy,
} from '@/lib/nutrition/meal-copy'

const entry = {
  logged_date: '2026-12-17',
  meal_type: 'lunch' as const,
  food_id: 'food-1',
  custom_name: null,
  quantity_g: 200,
  servings: null,
  calories: 260,
  carbs_g: 56,
  protein_g: 6,
  fat_g: 0.6,
}

describe('buildMealEntryInsertObject', () => {
  it('reprend l’entrée telle quelle (restauration)', () => {
    expect(buildMealEntryInsertObject(entry)).toEqual(entry)
  })

  it('copie vers un autre jour et un autre repas sans toucher aux quantités', () => {
    expect(
      buildMealEntryInsertObject(entry, { loggedDate: '2026-12-18', mealType: 'dinner' }),
    ).toEqual({ ...entry, logged_date: '2026-12-18', meal_type: 'dinner' })
  })

  it('garde le nom d’un ajout rapide (sans aliment)', () => {
    const quick = { ...entry, food_id: null, custom_name: 'Sandwich', quantity_g: null, servings: null }
    expect(buildMealEntryInsertObject(quick, { loggedDate: '2026-12-18', mealType: 'lunch' })).toMatchObject({
      food_id: null,
      custom_name: 'Sandwich',
      logged_date: '2026-12-18',
    })
  })

  it('n’expose ni id ni user_id (générés à l’insertion)', () => {
    const object = buildMealEntryInsertObject({ ...entry, id: 'x', user_id: 'u' } as typeof entry)
    expect(object).not.toHaveProperty('id')
    expect(object).not.toHaveProperty('user_id')
  })
})

describe('résumé de copie', () => {
  it('compte et additionne les calories (valeurs invalides ignorées)', () => {
    const summary = summarizeMealCopy([{ calories: 260 }, { calories: 180.4 }, { calories: Number.NaN }])
    expect(summary).toEqual({ count: 3, calories: 440.4 })
    expect(formatMealCopySummary(summary)).toBe('3 aliments · 440 kcal')
  })

  it('singulier', () => {
    expect(formatMealCopySummary({ count: 1, calories: 80 })).toBe('1 aliment · 80 kcal')
    expect(formatMealCopyToast(1)).toBe('1 aliment ajouté')
    expect(formatMealCopyToast(2)).toBe('2 aliments ajoutés')
  })
})
