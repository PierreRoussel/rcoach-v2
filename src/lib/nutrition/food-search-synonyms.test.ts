import { describe, expect, it } from 'vitest'

import { expandFoodSearchSynonyms } from '@/lib/nutrition/food-search-synonyms'
import {
  extractFoodSearchTokens,
  normalizeFoodSearchQuery,
  scoreFoodSearchItem,
} from '@/lib/nutrition/food-search-tokens'

function expand(query: string) {
  return expandFoodSearchSynonyms(normalizeFoodSearchQuery(query))
}

describe('expandFoodSearchSynonyms', () => {
  it.each([
    ['blanc de poulet', ['poulet filet']],
    ['Blanc de poulet grillé', ['poulet filet grille']],
    ['escalope de dinde', ['dinde escalope']],
    ['whey', ['proteine poudre']],
    ['protéine en poudre', ['whey']],
    ['patate', ['pomme de terre']],
    ['yoghourt', ['yaourt']],
    ['pb', ['beurre de cacahuete']],
    ["lait d’amande", ['boisson amande']],
    ['avoine', ["flocon d'avoine"]],
    ['skyr', ['fromage blanc']],
    ['protéine de lactosérum', ['whey']],
    ["beurre d'amande", ["puree d'amande"]],
    ['beurre de cajou', ['puree de cajou']],
    ['cream of rice', ['creme de riz']],
    ['malto', ['maltodextrine']],
    ['mass gainer', ['gainer']],
    ['barre de protéines', ['barre proteinee']],
  ])('%s → %j', (query, expected) => {
    expect(expand(query)).toEqual(expected)
  })

  it.each(['patate douce', 'flocons d’avoine', 'poulet', 'riz', 'steak haché de boeuf', ''])(
    'ne réécrit pas « %s »',
    (query) => {
      expect(expand(query)).toEqual([])
    },
  )

  it('ne matche que des mots entiers', () => {
    expect(expand('pbx')).toEqual([])
    expect(expand('whey isolate')).toEqual(['proteine poudre isolate', 'whey isolat'])
    expect(expand('maltodextrine')).toEqual([])
  })
})

describe('classement avec synonymes', () => {
  it('« blanc de poulet » classe « Poulet, filet » devant « Riz blanc »', () => {
    const query = 'blanc de poulet'
    const tokens = extractFoodSearchTokens(query)
    const fillet = scoreFoodSearchItem(
      { source: 'ciqual', name: 'Poulet, filet, sans peau, cru' },
      query,
      tokens,
    )
    const rice = scoreFoodSearchItem({ source: 'ciqual', name: 'Riz blanc, cuit' }, query, tokens)
    expect(fillet).toBeGreaterThan(rice)
  })
})
