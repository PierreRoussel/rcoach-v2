import { describe, expect, it } from 'vitest'

import {
  formatFoodDisplayName,
  formatPer100gPreview,
  mapFoodToSearchResult,
  resolveCreateFoodPrefill,
  normalizeFoodNutrients,
  resolveFoodSearchSource,
  foodSearchResultPreviewFood,
} from '@/lib/nutrition/food-search-result'
import { formatFoodPortionPreview } from '@/lib/nutrition/frequent-portion'
import { resolveQuickAddPortion } from '@/lib/nutrition/portion-options'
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

describe('formatFoodDisplayName', () => {
  it.each([
    [
      'Pâtes alimentaires, cuites, sans sel ajouté',
      { title: 'Pâtes alimentaires', qualifiers: null, cookingState: 'cuit' },
    ],
    [
      'Poulet, filet, sans peau, cuit',
      { title: 'Poulet, filet', qualifiers: 'sans peau', cookingState: 'cuit' },
    ],
    ['Oeuf, cru', { title: 'Oeuf', qualifiers: null, cookingState: 'cru' }],
    [
      "Oeuf, blanc (blanc d'oeuf, cru), cru",
      { title: 'Oeuf', qualifiers: "blanc (blanc d'oeuf, cru)", cookingState: 'cru' },
    ],
    [
      'Riz blanc, cuit, non salé',
      { title: 'Riz blanc', qualifiers: 'non salé', cookingState: 'cuit' },
    ],
    [
      'Sauce tomate aux oignons, préemballée',
      { title: 'Sauce tomate aux oignons', qualifiers: null, cookingState: null },
    ],
    [
      'Boeuf, steak haché 15% MG, grillé',
      { title: 'Boeuf', qualifiers: 'steak haché 15% MG, grillé', cookingState: 'cuit' },
    ],
  ])('%s', (name, expected) => {
    expect(formatFoodDisplayName(name, 'ciqual')).toEqual({ ...expected, fullName: name })
  })

  it('moves a trailing cooking word of a comma-less name to the pill', () => {
    expect(formatFoodDisplayName('Oeuf cru', 'ciqual')).toMatchObject({
      title: 'Oeuf',
      cookingState: 'cru',
    })
    expect(formatFoodDisplayName('Oeuf de caille, cru', 'ciqual').title).toBe('Oeuf de caille')
    expect(formatFoodDisplayName('Poulet, filet sans peau cru, bio', 'ciqual')).toMatchObject({
      title: 'Poulet',
      qualifiers: 'filet sans peau, bio',
      cookingState: 'cru',
    })
  })

  it('decodes raw XML entities stored by the CIQUAL import', () => {
    expect(formatFoodDisplayName('Oeuf d&apos;oie, cru', 'ciqual')).toMatchObject({
      title: "Oeuf d'oie",
      fullName: "Oeuf d'oie, cru",
    })
    expect(
      formatFoodDisplayName('Oeuf, blanc (blanc d&apos;oeuf), cru', 'ciqual').qualifiers,
    ).toBe("blanc (blanc d'oeuf)")
    expect(formatFoodDisplayName('Lait &amp; céréales', 'open_food_facts').title).toBe(
      'Lait & céréales',
    )
  })

  it('formats RCoach generic names like CIQUAL (title, qualifiers, cooking pill)', () => {
    expect(formatFoodDisplayName('Pâtes de lentilles corail, crues', 'rcoach')).toMatchObject({
      title: 'Pâtes de lentilles corail',
      qualifiers: null,
      cookingState: 'cru',
    })
    expect(formatFoodDisplayName('Skyr nature, 0 % MG', 'rcoach')).toMatchObject({
      title: 'Skyr nature, 0 % MG',
      cookingState: null,
    })
    expect(
      formatFoodDisplayName('Whey concentrée, poudre nature (protéine de lactosérum)', 'rcoach'),
    ).toMatchObject({
      title: 'Whey concentrée',
      qualifiers: 'poudre nature (protéine de lactosérum)',
    })
  })

  it('keeps non-CIQUAL names untouched', () => {
    expect(formatFoodDisplayName('Skyr nature, Siggi’s', 'open_food_facts')).toEqual({
      title: 'Skyr nature, Siggi’s',
      qualifiers: null,
      cookingState: null,
      fullName: 'Skyr nature, Siggi’s',
    })
  })
})

describe('resolveCreateFoodPrefill', () => {
  it('turns the query into a capitalized name', () => {
    expect(resolveCreateFoodPrefill('  galette   maison ')).toEqual({
      mode: 'manual',
      name: 'Galette maison',
    })
    expect(resolveCreateFoodPrefill('œuf mollet')).toEqual({ mode: 'manual', name: 'Œuf mollet' })
  })

  it('routes barcodes to the barcode mode', () => {
    expect(resolveCreateFoodPrefill('3017620422003')).toEqual({
      mode: 'barcode',
      barcode: '3017620422003',
    })
  })

  it('caps the name length and ignores too-short queries', () => {
    expect(resolveCreateFoodPrefill('a')).toBeNull()
    const prefill = resolveCreateFoodPrefill('x'.repeat(200))
    expect(prefill?.mode === 'manual' && prefill.name.length).toBe(120)
  })
})

describe('formatPer100gPreview', () => {
  it('shows kcal and proteins per 100 g for live Open Food Facts results', () => {
    expect(formatPer100gPreview({ calories: 389.6, proteinG: 13.54 })).toBe(
      '100 g · 390 kcal · 13,5 g prot.',
    )
  })

  it('omits missing proteins', () => {
    expect(formatPer100gPreview({ calories: 42, proteinG: 0 })).toBe('100 g · 42 kcal')
    expect(formatPer100gPreview({ calories: Number.NaN, proteinG: Number.NaN })).toBe(
      '100 g · 0 kcal',
    )
  })
})

describe('foodSearchResultPreviewFood (F8)', () => {
  it('affiche la portion OFF réellement ajoutée par le bouton +, pas 100 g', () => {
    const result = {
      id: 'off:123',
      name: 'Granola chocolat',
      brand: 'Marque',
      calories: 400,
      carbsG: 60,
      proteinG: 8,
      fatG: 14,
      servingSizeG: 30,
      servingLabel: '30 g',
      source: 'open_food_facts_live' as const,
    }
    const food = foodSearchResultPreviewFood(result)
    const { portion } = resolveQuickAddPortion(food, undefined)
    expect(formatFoodPortionPreview(food, portion)).toBe('30 g · 120 kcal')
  })
})
