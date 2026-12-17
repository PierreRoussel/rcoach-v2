import { describe, expect, it } from 'vitest'

import {
  extractFoodSearchTokens,
  buildFoodSearchHaystack,
  detectFoodCookingState,
  foodSearchTokenMatches,
  matchesAllFoodSearchTokens,
  scoreCiqualFoodMatch,
  scoreFoodSearchMatch,
  singularizeFoodSearchWord,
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

describe('ligatures, apostrophes et pluriels', () => {
  it('folds œ / æ and typographic apostrophes', () => {
    expect(buildFoodSearchHaystack('Pâtes aux Œufs frais')).toBe('pates aux oeufs frais')
    expect(buildFoodSearchHaystack('Flocons d’avoine')).toBe("flocons d'avoine")
    expect(buildFoodSearchHaystack('Oeuf d&apos;oie')).toBe("oeuf d'oie")
  })

  it('splits tokens on apostrophes and drops the elided article', () => {
    expect(extractFoodSearchTokens('flocons d’avoine')).toEqual(['flocons', 'avoine'])
    expect(extractFoodSearchTokens("flocons d'avoine")).toEqual(['flocons', 'avoine'])
  })

  it('matches « œufs » against « Oeuf, cru » and « flocons » against « Flocon »', () => {
    expect(
      matchesAllFoodSearchTokens(buildFoodSearchHaystack('Oeuf, cru'), extractFoodSearchTokens('œufs')),
    ).toBe(true)
    expect(
      matchesAllFoodSearchTokens(
        buildFoodSearchHaystack("Flocon d'avoine"),
        extractFoodSearchTokens('flocons d’avoine'),
      ),
    ).toBe(true)
  })

  it('singularizes words of 4+ letters only', () => {
    expect(singularizeFoodSearchWord('flocons')).toBe('flocon')
    expect(singularizeFoodSearchWord('gateaux')).toBe('gateau')
    expect(singularizeFoodSearchWord('pois')).toBe('poi')
    expect(singularizeFoodSearchWord('jus')).toBe('jus')
    expect(singularizeFoodSearchWord('express')).toBe('express')
  })

  it('ranks « Oeuf, cru » first for « œuf »', () => {
    const names = ["Oeuf, blanc (blanc d'oeuf), cru", 'Oeuf de caille, cru', 'Oeuf, cru', 'Oeuf, dur']
    const tokens = extractFoodSearchTokens('œuf')
    const ranked = [...names].sort(
      (left, right) =>
        scoreCiqualFoodMatch(right, 'œuf', tokens) - scoreCiqualFoodMatch(left, 'œuf', tokens),
    )
    expect(ranked[0]).toBe('Oeuf, cru')
  })
})

describe('état de cuisson tapé dans la requête', () => {
  it('detects raw / cooked words', () => {
    expect(detectFoodCookingState('Poulet, filet, cuit')).toBe('cuit')
    expect(detectFoodCookingState('Tomate, crue')).toBe('cru')
    expect(detectFoodCookingState('Boeuf, grillé')).toBe('cuit')
    expect(detectFoodCookingState('Pâtes de blé dur')).toBeNull()
  })

  it('« riz cru » remonte le riz cru malgré la préférence cuite par défaut', () => {
    const tokens = extractFoodSearchTokens('riz cru')
    const raw = scoreCiqualFoodMatch('Riz blanc, cru', 'riz cru', tokens)
    const cooked = scoreCiqualFoodMatch('Riz blanc, cuit, non salé', 'riz cru', tokens)
    expect(raw).toBeGreaterThan(cooked)
  })

  it('« tomate cuite » remonte la tomate cuite malgré la préférence crue', () => {
    const tokens = extractFoodSearchTokens('tomate cuite')
    const raw = scoreCiqualFoodMatch('Tomate, crue', 'tomate cuite', tokens)
    const cooked = scoreCiqualFoodMatch('Tomate, cuite', 'tomate cuite', tokens)
    expect(cooked).toBeGreaterThan(raw)
  })
})
