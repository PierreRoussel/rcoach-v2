import { describe, expect, it } from 'vitest'

import {
  extractFoodSearchTokens,
  buildFoodSearchHaystack,
  detectFoodCookingState,
  isGenericCatalogFoodSource,
  foodSearchTokenMatches,
  matchesAllFoodSearchTokens,
  scoreCiqualFoodMatch,
  scoreFoodSearchMatch,
  singularizeFoodSearchWord,
  sortFoodSearchResults,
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

describe('sortFoodSearchResults', () => {
  it('sorts all sources together: a name starting with the query beats a CIQUAL sauce', () => {
    const items = [
      { source: 'open_food_facts', name: 'Tomate cerise bio', brand: null, barcode: null },
      { source: 'ciqual', name: 'Sauce tomate, préemballée', brand: null, barcode: null },
      { source: 'ciqual', name: 'Tomate ronde, crue', brand: null, barcode: null },
      { source: 'user', name: 'Ma tomate maison', brand: null, barcode: null },
    ]

    const sorted = sortFoodSearchResults(items, 'tomate', ['tomate'], (item) => item)

    expect(sorted.map((item) => item.name)).toEqual([
      'Tomate ronde, crue',
      'Tomate cerise bio',
      'Ma tomate maison',
      'Sauce tomate, préemballée',
    ])
  })

  it('breaks score ties with source order: CIQUAL → mine → community → OFF base → OFF live', () => {
    const items = [
      { source: 'open_food_facts_live', name: 'Riz basmati', brand: null, barcode: null },
      { source: 'open_food_facts', name: 'Riz basmati', brand: null, barcode: null },
      { source: 'community', name: 'Riz basmati', brand: null, barcode: null },
      { source: 'user', name: 'Riz basmati', brand: null, barcode: null },
    ]

    const sorted = sortFoodSearchResults(items, 'riz', ['riz'], (item) => item)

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

describe('tri unique toutes sources (P13)', () => {
  function rank(query: string, items: Array<{ source: string; name: string; brand?: string | null }>) {
    return sortFoodSearchResults(items, query, extractFoodSearchTokens(query), (item) => item).map(
      (item) => `${item.source}:${item.name}`,
    )
  }

  it('« flocons d’avoine » : CIQUAL et mes « Flocon d’avoine » devant les produits OFF', () => {
    const ranked = rank('flocons d’avoine', [
      { source: 'open_food_facts', name: "Flocons d'avoine", brand: 'Bjorg' },
      { source: 'open_food_facts', name: "Flocons d'avoine complète", brand: 'Quaker' },
      { source: 'open_food_facts', name: "Crackers bio graines de chia et flocons avoine" },
      { source: 'user', name: "Flocon d'avoine" },
      { source: 'ciqual', name: "Flocon d'avoine" },
    ])
    expect(ranked.slice(0, 2)).toEqual(["ciqual:Flocon d'avoine", "user:Flocon d'avoine"])
    expect(ranked.at(-1)).toBe('open_food_facts:Crackers bio graines de chia et flocons avoine')
  })

  it('« poulet » : le filet CIQUAL devant les plats OFF', () => {
    const ranked = rank('poulet', [
      { source: 'open_food_facts', name: 'Aiguillettes de poulet panées' },
      { source: 'open_food_facts', name: 'Poulet rôti label rouge' },
      { source: 'ciqual', name: 'Poulet, filet sans peau cru' },
      { source: 'ciqual', name: 'Blanquette de poulet, préemballée' },
    ])
    expect(ranked[0]).toBe('ciqual:Poulet, filet sans peau cru')
    expect(ranked.indexOf('open_food_facts:Poulet rôti label rouge')).toBeLessThan(
      ranked.indexOf('open_food_facts:Aiguillettes de poulet panées'),
    )
  })

  it('« riz » : le riz cuit CIQUAL en tête, un produit OFF « Riz … » devant un plat CIQUAL', () => {
    const ranked = rank('riz', [
      { source: 'ciqual', name: 'Salade de riz, préemballée' },
      { source: 'open_food_facts', name: 'Riz basmati', brand: 'Taureau Ailé' },
      { source: 'ciqual', name: 'Riz blanc cuit' },
      { source: 'user', name: 'Gâteau de riz maison' },
    ])
    expect(ranked[0]).toBe('ciqual:Riz blanc cuit')
    expect(ranked.indexOf('open_food_facts:Riz basmati')).toBeLessThan(
      ranked.indexOf('ciqual:Salade de riz, préemballée'),
    )
  })

  it('« œuf » : « Oeuf cru » CIQUAL devant les pâtes aux œufs OFF', () => {
    const ranked = rank('œuf', [
      { source: 'open_food_facts', name: 'Pâtes aux œufs frais' },
      { source: 'open_food_facts', name: 'Oeufs plein air x6' },
      { source: 'ciqual', name: 'Oeuf cru' },
      { source: 'ciqual', name: "Oeuf, blanc (blanc d'oeuf), cru" },
    ])
    expect(ranked[0]).toBe('ciqual:Oeuf cru')
    expect(ranked.at(-1)).toBe('open_food_facts:Pâtes aux œufs frais')
  })
})

describe('catalogue générique RCoach (source rcoach)', () => {
  function rank(query: string, items: Array<{ source: string; name: string; brand?: string | null }>) {
    return sortFoodSearchResults(items, query, extractFoodSearchTokens(query), (item) => item).map(
      (item) => `${item.source}:${item.name}`,
    )
  }

  it('est reconnu comme catalogue générique, comme CIQUAL', () => {
    expect(isGenericCatalogFoodSource('rcoach')).toBe(true)
    expect(isGenericCatalogFoodSource('ciqual')).toBe(true)
    expect(isGenericCatalogFoodSource('open_food_facts')).toBe(false)
    expect(isGenericCatalogFoodSource(undefined)).toBe(false)
  })

  it('« whey » : la whey générique devant les produits OFF', () => {
    const ranked = rank('whey', [
      { source: 'open_food_facts', name: 'Barre chocolat whey', brand: 'Marque' },
      { source: 'open_food_facts', name: 'Whey protein vanille', brand: 'Marque' },
      { source: 'rcoach', name: 'Whey concentrée, poudre nature (protéine de lactosérum)' },
    ])
    expect(ranked[0]).toBe('rcoach:Whey concentrée, poudre nature (protéine de lactosérum)')
  })

  it('à score égal : CIQUAL, puis RCoach, puis mes aliments', () => {
    const ranked = rank('skyr', [
      { source: 'user', name: 'Skyr nature' },
      { source: 'rcoach', name: 'Skyr nature' },
      { source: 'ciqual', name: 'Skyr nature' },
    ])
    expect(ranked).toEqual(['ciqual:Skyr nature', 'rcoach:Skyr nature', 'user:Skyr nature'])
  })

  it('une source inconnue (valeur future) ne casse pas le tri et passe en dernier', () => {
    const ranked = rank('skyr', [
      { source: 'future_source', name: 'Skyr nature' },
      { source: 'open_food_facts', name: 'Skyr nature' },
    ])
    expect(ranked).toEqual(['open_food_facts:Skyr nature', 'future_source:Skyr nature'])
  })
})
