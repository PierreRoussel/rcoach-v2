import { describe, expect, it } from 'vitest'

import {
  extractFoodSearchTokens,
  buildFoodSearchHaystack,
  foodSearchTokenMatches,
  matchesAllFoodSearchTokens,
  scoreCiqualFoodMatch,
  scoreFoodSearchMatch,
  sortFoodSearchResultsGrouped,
} from '@/lib/nutrition/food-search-tokens'

describe('extractFoodSearchTokens', () => {
  it('drops french stop words and deduplicates', () => {
    expect(extractFoodSearchTokens('jus de pomme jaf')).toEqual(['jus', 'pomme', 'jaf'])
  })
})

describe('foodSearchTokenMatches', () => {
  it('matches partial brand prefixes', () => {
    expect(foodSearchTokenMatches('pur jus de pomme jafaden', 'jaf')).toBe(true)
  })
})

describe('matchesAllFoodSearchTokens', () => {
  it('matches product name and brand across fields', () => {
    const haystack = 'jus de pomme jafaden'
    expect(matchesAllFoodSearchTokens(haystack, ['jus', 'pomme', 'jaf'])).toBe(true)
  })

  it('matches when query accents differ from stored name', () => {
    const haystack = buildFoodSearchHaystack('Le pané vegetal')
    expect(matchesAllFoodSearchTokens(haystack, extractFoodSearchTokens('pané végétal'))).toBe(
      true,
    )
  })
})

describe('scoreFoodSearchMatch', () => {
  it('prefers exact phrase matches', () => {
    const exact = scoreFoodSearchMatch('pur jus de pomme jafaden', 'jus de pomme jaf', [
      'jus',
      'pomme',
      'jaf',
    ])
    const partial = scoreFoodSearchMatch('jus de pomme citron', 'jus de pomme jaf', [
      'jus',
      'pomme',
      'jaf',
    ])

    expect(exact).toBeGreaterThan(partial)
  })
})

describe('scoreCiqualFoodMatch', () => {
  it('prefers raw simple ingredients over processed tomato products', () => {
    const raw = scoreCiqualFoodMatch('Tomate ronde, crue', 'tomate', ['tomate'])
    const sauce = scoreCiqualFoodMatch('Sauce tomate aux oignons, préemballée', 'tomate', ['tomate'])

    expect(raw).toBeGreaterThan(sauce)
  })
})

describe('sortFoodSearchResultsGrouped', () => {
  it('keeps CIQUAL foods first and sorts each group by relevance', () => {
    const items = [
      { source: 'open_food_facts', name: 'Tomate cerise bio', brand: null, barcode: null },
      { source: 'ciqual', name: 'Sauce tomate, préemballée', brand: null, barcode: null },
      { source: 'ciqual', name: 'Tomate ronde, crue', brand: null, barcode: null },
      { source: 'user', name: 'Ma tomate maison', brand: null, barcode: null },
    ]

    const sorted = sortFoodSearchResultsGrouped(items, 'tomate', ['tomate'], (item) => item)

    expect(sorted.map((item) => item.name)).toEqual([
      'Tomate ronde, crue',
      'Sauce tomate, préemballée',
      'Ma tomate maison',
      'Tomate cerise bio',
    ])
  })

  it('breaks score ties with layer order: mine → community → OFF base → OFF live', () => {
    const items = [
      { source: 'open_food_facts_live', name: 'Riz basmati', brand: null, barcode: null },
      { source: 'open_food_facts', name: 'Riz basmati', brand: null, barcode: null },
      { source: 'community', name: 'Riz basmati', brand: null, barcode: null },
      { source: 'user', name: 'Riz basmati', brand: null, barcode: null },
    ]

    const sorted = sortFoodSearchResultsGrouped(items, 'riz', ['riz'], (item) => item)

    expect(sorted.map((item) => item.source)).toEqual([
      'user',
      'community',
      'open_food_facts',
      'open_food_facts_live',
    ])
  })
})

describe('scoreCiqualFoodMatch — féculents', () => {
  const ciqualRiceNames = [
    'Riz cantonais, plat préparé',
    'Riz au lait, préemballé',
    'Riz blanc, cru',
    'Galette de riz soufflé',
    'Riz complet, cuit, non salé',
    'Salade de riz, préemballée',
    'Riz blanc, cuit, non salé',
    'Riz basmati, cru',
  ]

  it('ranks « Riz blanc, cuit » first for the query « riz »', () => {
    const ranked = [...ciqualRiceNames].sort(
      (left, right) =>
        scoreCiqualFoodMatch(right, 'riz', ['riz']) - scoreCiqualFoodMatch(left, 'riz', ['riz']),
    )

    expect(ranked[0]).toBe('Riz blanc, cuit, non salé')
    expect(ranked.indexOf('Riz cantonais, plat préparé')).toBeGreaterThan(
      ranked.indexOf('Riz blanc, cru'),
    )
  })

  it('still prefers raw vegetables over cooked ones', () => {
    const raw = scoreCiqualFoodMatch('Tomate, crue', 'tomate', ['tomate'])
    const cooked = scoreCiqualFoodMatch('Tomate, cuite', 'tomate', ['tomate'])

    expect(raw).toBeGreaterThan(cooked)
  })
})
