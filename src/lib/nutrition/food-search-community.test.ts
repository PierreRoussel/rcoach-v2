import type { NhostClient } from '@nhost/nhost-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  SEARCH_CIQUAL_FOODS,
  SEARCH_COMMUNITY_FOODS,
  SEARCH_OFF_CATALOG_FOODS,
  SEARCH_RCOACH_FOODS,
  SEARCH_USER_FOODS,
} from '@/lib/graphql/operations'
import type { Food } from '@/lib/nutrition/types'

const graphqlRequest = vi.fn()

vi.mock('@/lib/graphql/request', () => ({
  graphqlRequest: (...args: unknown[]) => graphqlRequest(...args),
}))

const {
  buildTokenAndSearchQuery,
  CIQUAL_SEARCH_LIMIT,
  countRelevantFoodMatches,
  searchFoodsInDatabase,
  shouldSearchOffLive,
} = await import('@/lib/nutrition/food-search')

const nhost = {} as NhostClient
const ME = '11111111-1111-1111-1111-111111111111'
const OTHER = '22222222-2222-2222-2222-222222222222'

function food(overrides: Partial<Food> & Pick<Food, 'id' | 'name' | 'source'>): Food {
  return {
    user_id: null,
    barcode: null,
    brand: null,
    calories: 100,
    carbs_g: 10,
    protein_g: 5,
    fat_g: 2,
    salt_g: null,
    sugar_g: null,
    saturated_fat_g: null,
    serving_size_g: 100,
    serving_label: '100 g',
    off_product_id: null,
    ciqual_code: null,
    created_at: '',
    updated_at: '',
    ...overrides,
  }
}

describe('CIQUAL_SEARCH_LIMIT', () => {
  it('returns at least 8 CIQUAL candidates', () => {
    expect(CIQUAL_SEARCH_LIMIT).toBeGreaterThanOrEqual(8)
  })
})

describe('buildTokenAndSearchQuery', () => {
  it('scopes community to other users and orphans', () => {
    const query = buildTokenAndSearchQuery(['riz', 'maison'], 'community')

    expect(query).toContain('$userId: uuid!')
    expect(query).toContain('{ source: { _eq: user } }')
    expect(query).toContain('{ user_id: { _neq: $userId } }')
    expect(query).toContain('{ user_id: { _is_null: true } }')
  })
})

describe('countRelevantFoodMatches / shouldSearchOffLive', () => {
  const rice = [
    { name: 'Riz blanc, cuit' },
    { name: 'Riz basmati' },
  ]

  it('counts every result for single-token queries', () => {
    expect(countRelevantFoodMatches(rice, 'riz')).toBe(2)
  })

  it('only counts results matching all tokens for multi-token queries', () => {
    expect(countRelevantFoodMatches(rice, 'riz basmati')).toBe(1)
  })

  it('triggers OFF live when relevant results are below the threshold (not only 0)', () => {
    expect(shouldSearchOffLive(rice, 'riz')).toBe(true)
    expect(shouldSearchOffLive(rice, 'riz', 2)).toBe(false)
  })
})

describe('searchFoodsInDatabase — communauté', () => {
  beforeEach(() => {
    graphqlRequest.mockReset()
  })

  it('queries community foods and keeps the layer order mine → CIQUAL → community → OFF', async () => {
    const mine = food({ id: 'mine', name: 'Riz maison', source: 'user', user_id: ME })
    const ciqual = food({
      id: 'ciqual',
      name: 'Riz blanc, cuit, non salé',
      source: 'ciqual',
      ciqual_code: '9100',
    })
    const community = food({ id: 'community', name: 'Riz au curry', source: 'user', user_id: OTHER })
    const off = food({
      id: 'off',
      name: 'Riz long grain',
      source: 'open_food_facts',
      off_product_id: '123',
    })

    graphqlRequest.mockImplementation(async (_client: unknown, query: string) => {
      if (query === SEARCH_USER_FOODS) return { foods: [mine] }
      if (query === SEARCH_COMMUNITY_FOODS) return { foods: [community] }
      if (query === SEARCH_CIQUAL_FOODS) return { prefixMatches: [ciqual], containsMatches: [] }
      if (query === SEARCH_OFF_CATALOG_FOODS) return { prefixMatches: [], containsMatches: [off] }
      return { foods: [] }
    })

    const results = await searchFoodsInDatabase(nhost, 'riz', { userId: ME, totalLimit: 3 })

    const communityCall = graphqlRequest.mock.calls.find(
      ([, query]) => query === SEARCH_COMMUNITY_FOODS,
    )
    expect(communityCall?.[2]).toMatchObject({ userId: ME })
    // totalLimit 3 : la couche OFF base est coupée, la communauté passe avant.
    expect(results.map((result) => result.id).sort()).toEqual(['ciqual', 'community', 'mine'])
    expect(results[0]?.id).toBe('ciqual')
  })

  it('skips the community layer without a user id', async () => {
    graphqlRequest.mockResolvedValue({ foods: [], prefixMatches: [], containsMatches: [] })

    await searchFoodsInDatabase(nhost, 'riz')

    expect(graphqlRequest.mock.calls.some(([, query]) => query === SEARCH_COMMUNITY_FOODS)).toBe(
      false,
    )
  })
})

describe('searchFoodsInDatabase — catalogue CIQUAL classé avant la coupe', () => {
  beforeEach(() => {
    graphqlRequest.mockReset()
  })

  function ciqualFood(code: string, name: string) {
    return food({ id: `ciqual-${code}`, name, source: 'ciqual', ciqual_code: code })
  }

  it('« poulet » : le filet de poulet passe devant 30 plats alphabétiques', async () => {
    const dishes = Array.from({ length: 30 }, (_, index) =>
      ciqualFood(`d${index}`, `A${String(index).padStart(2, '0')} plat au poulet, préemballé`),
    )
    const fillet = ciqualFood('36018', 'Poulet, filet, sans peau, cru')

    graphqlRequest.mockImplementation(async (_client: unknown, query: string) => {
      if (query === SEARCH_CIQUAL_FOODS) {
        return { prefixMatches: [fillet], containsMatches: [...dishes, fillet] }
      }
      return { foods: [], prefixMatches: [], containsMatches: [] }
    })

    const results = await searchFoodsInDatabase(nhost, 'poulet', { userId: ME })

    expect(results[0]?.name).toBe('Poulet, filet, sans peau, cru')
    const ciqualCall = graphqlRequest.mock.calls.find(([, query]) => query === SEARCH_CIQUAL_FOODS)
    expect(ciqualCall?.[2]).toMatchObject({ prefix: 'poulet%', pattern: '%poulet%' })
    expect(ciqualCall?.[2].limit).toBeGreaterThanOrEqual(CIQUAL_SEARCH_LIMIT * 4)
  })

  it('« œuf » : motif replié « oeuf » + variante « œuf », « Oeuf, cru » en tête', async () => {
    const candidates = [
      ciqualFood('22000', 'Oeuf, blanc (blanc d\'oeuf), cru'),
      ciqualFood('22001', 'Oeuf de caille, cru'),
      ciqualFood('22002', 'Oeuf, cru'),
      ciqualFood('22003', 'Oeuf, dur'),
    ]

    graphqlRequest.mockImplementation(async (_client: unknown, query: string) => {
      if (query === SEARCH_CIQUAL_FOODS) {
        return { prefixMatches: candidates, containsMatches: [] }
      }
      return { foods: [], prefixMatches: [], containsMatches: [] }
    })

    const results = await searchFoodsInDatabase(nhost, 'œuf', { userId: ME })

    expect(results[0]?.name).toBe('Oeuf, cru')
    const ciqualCall = graphqlRequest.mock.calls.find(([, query]) => query === SEARCH_CIQUAL_FOODS)
    expect(ciqualCall?.[2]).toMatchObject({
      prefix: 'oeuf%',
      prefixAlt: 'œuf%',
      // Requête courte : « contient » limité aux débuts de mot.
      pattern: '% oeuf%',
      patternAlt: '% œuf%',
    })
    const userCall = graphqlRequest.mock.calls.find(([, query]) => query === SEARCH_USER_FOODS)
    expect(userCall?.[2]).toMatchObject({ pattern: 'oeuf%', patternAlt: 'œuf%' })
  })
})

describe('searchFoodsInDatabase — synonymes', () => {
  beforeEach(() => {
    graphqlRequest.mockReset()
  })

  it('« blanc de poulet » ajoute la couche CIQUAL « poulet filet »', async () => {
    const fillet = food({
      id: 'fillet',
      name: 'Poulet, filet, sans peau, cru',
      source: 'ciqual',
      ciqual_code: '36018',
    })

    graphqlRequest.mockImplementation(
      async (_client: unknown, query: string, variables: Record<string, unknown>) => {
        if (
          query.includes('SearchFoodsByTokens') &&
          query.includes('ciqual') &&
          variables.token0 === 'poulet%' &&
          variables.token1 === '%filet%'
        ) {
          return { foods: [fillet] }
        }
        return { foods: [], prefixMatches: [], containsMatches: [] }
      },
    )

    const results = await searchFoodsInDatabase(nhost, 'blanc de poulet', { userId: ME })

    expect(results[0]?.id).toBe('fillet')
  })
})

describe('searchFoodsInDatabase — une seule vague réseau', () => {
  beforeEach(() => {
    graphqlRequest.mockReset()
  })

  it('lance mes aliments, communauté, CIQUAL, générique RCoach et OFF base ensemble', async () => {
    let inFlight = 0
    let maxInFlight = 0
    graphqlRequest.mockImplementation(async () => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 5))
      inFlight -= 1
      return {
        foods: [food({ id: 'x', name: 'Poulet rôti', source: 'user', user_id: ME })],
        prefixMatches: [],
        containsMatches: [],
      }
    })

    await searchFoodsInDatabase(nhost, 'poulet', { userId: ME })

    expect(graphqlRequest).toHaveBeenCalledTimes(5)
    expect(maxInFlight).toBe(5)
  })
})

describe('searchFoodsInDatabase — catalogue générique RCoach', () => {
  beforeEach(() => {
    graphqlRequest.mockReset()
  })

  const whey = food({
    id: 'rcoach-whey',
    name: 'Whey concentrée, poudre nature (protéine de lactosérum)',
    source: 'rcoach',
    calories: 390,
    protein_g: 75,
    serving_size_g: 30,
    serving_label: 'dose',
  })
  const offWhey = food({
    id: 'off-whey',
    name: 'Barre chocolat whey',
    source: 'open_food_facts',
    off_product_id: '321',
  })

  it('« whey » : la whey générique RCoach en tête, devant OFF', async () => {
    graphqlRequest.mockImplementation(async (_client: unknown, query: string) => {
      if (query === SEARCH_RCOACH_FOODS) return { prefixMatches: [whey], containsMatches: [whey] }
      if (query === SEARCH_OFF_CATALOG_FOODS) return { prefixMatches: [], containsMatches: [offWhey] }
      return { foods: [], prefixMatches: [], containsMatches: [] }
    })

    const results = await searchFoodsInDatabase(nhost, 'whey', { userId: ME })

    expect(results.map((result) => result.id)).toEqual(['rcoach-whey', 'off-whey'])
    const rcoachCall = graphqlRequest.mock.calls.find(([, query]) => query === SEARCH_RCOACH_FOODS)
    expect(rcoachCall?.[2]).toMatchObject({ prefix: 'whey%' })
  })

  it('« protéine de lactosérum » trouve la whey via synonyme (couche RCoach par tokens)', async () => {
    graphqlRequest.mockImplementation(
      async (_client: unknown, query: string, variables: Record<string, unknown>) => {
        if (
          query.includes('SearchFoodsByTokens') &&
          query.includes('_eq: rcoach') &&
          variables.token0 === '%whey%'
        ) {
          return { foods: [whey] }
        }
        return { foods: [], prefixMatches: [], containsMatches: [] }
      },
    )

    const results = await searchFoodsInDatabase(nhost, 'protéine de lactosérum', { userId: ME })

    expect(results[0]?.id).toBe('rcoach-whey')
  })

  it('migration pas encore déployée : la couche RCoach échoue, le reste de la recherche tient', async () => {
    const ciqual = food({ id: 'ciqual', name: 'Skyr, nature', source: 'ciqual', ciqual_code: '19000' })
    graphqlRequest.mockImplementation(async (_client: unknown, query: string) => {
      if (query === SEARCH_RCOACH_FOODS || query.includes('_eq: rcoach')) {
        throw new Error('invalid input value for enum food_source: "rcoach"')
      }
      if (query === SEARCH_CIQUAL_FOODS) return { prefixMatches: [ciqual], containsMatches: [] }
      return { foods: [], prefixMatches: [], containsMatches: [] }
    })

    const results = await searchFoodsInDatabase(nhost, 'skyr', { userId: ME })

    expect(results.map((result) => result.id)).toEqual(['ciqual'])
  })
})
