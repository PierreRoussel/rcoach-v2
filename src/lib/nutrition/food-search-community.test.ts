import type { NhostClient } from '@nhost/nhost-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  SEARCH_CIQUAL_FOODS,
  SEARCH_COMMUNITY_FOODS,
  SEARCH_OFF_CATALOG_FOODS,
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
      if (query === SEARCH_CIQUAL_FOODS) return { foods: [ciqual] }
      if (query === SEARCH_OFF_CATALOG_FOODS) return { foods: [off] }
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
    graphqlRequest.mockResolvedValue({ foods: [] })

    await searchFoodsInDatabase(nhost, 'riz')

    expect(graphqlRequest.mock.calls.some(([, query]) => query === SEARCH_COMMUNITY_FOODS)).toBe(
      false,
    )
  })
})
