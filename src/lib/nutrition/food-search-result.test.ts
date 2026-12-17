import { describe, expect, it } from 'vitest'

import {
  mapFoodToSearchResult,
  normalizeFoodNutrients,
  resolveFoodSearchSource,
} from '@/lib/nutrition/food-search-result'
import type { Food } from '@/lib/nutrition/types'

const incompleteFood = {
  id: 'food-1',
  user_id: null,
  barcode: null,
  name: 'Test',
  brand: null,
  calories: undefined,
  carbs_g: undefined,
  protein_g: undefined,
  fat_g: undefined,
  salt_g: null,
  sugar_g: null,
  saturated_fat_g: null,
  serving_size_g: undefined,
  serving_label: '',
  source: 'user' as const,
  off_product_id: null,
  ciqual_code: null,
  created_at: '',
  updated_at: '',
} as unknown as Food

describe('normalizeFoodNutrients', () => {
  it('fills missing numeric fields with safe defaults', () => {
    expect(normalizeFoodNutrients(incompleteFood)).toMatchObject({
      calories: 0,
      carbs_g: 0,
      protein_g: 0,
      fat_g: 0,
      serving_size_g: 100,
      serving_label: '100 g',
    })
  })
})

describe('mapFoodToSearchResult', () => {
  it('exposes normalized food for portion preview', () => {
    const result = mapFoodToSearchResult(incompleteFood, { mode: 'servings', servings: 1 })

    expect(result.calories).toBe(0)
    expect(result.servingSizeG).toBe(100)
    expect(result.food?.serving_size_g).toBe(100)
  })
})

describe('resolveFoodSearchSource', () => {
  const me = 'user-me'

  it('marks foods created by another user as community', () => {
    expect(resolveFoodSearchSource({ source: 'user', user_id: 'user-other' }, me)).toBe(
      'community',
    )
  })

  it('marks orphan user foods (deleted account) as community', () => {
    expect(resolveFoodSearchSource({ source: 'user', user_id: null }, me)).toBe('community')
  })

  it('keeps my own foods as user', () => {
    expect(resolveFoodSearchSource({ source: 'user', user_id: me }, me)).toBe('user')
  })

  it('does not guess when the owner was not selected', () => {
    expect(resolveFoodSearchSource({ source: 'user' }, me)).toBe('user')
  })

  it('keeps catalog sources untouched', () => {
    expect(resolveFoodSearchSource({ source: 'ciqual', user_id: null }, me)).toBe('ciqual')
  })

  it('maps community results when the current user is known', () => {
    const communityFood: Food = {
      ...incompleteFood,
      user_id: 'user-other',
      calories: 120,
      carbs_g: 20,
      protein_g: 4,
      fat_g: 2,
      serving_size_g: 100,
    }
    const result = mapFoodToSearchResult(communityFood, undefined, me)
    expect(result.source).toBe('community')
  })
})
