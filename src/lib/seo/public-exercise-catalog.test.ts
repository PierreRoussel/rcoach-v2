import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/public-request', () => ({ publicGraphqlRequest: request }))

import {
  PUBLIC_CATALOG_PAGE_SIZE,
  collectCatalogPages,
  fetchAllPublicExerciseCatalog,
  legacyExerciseSlugs,
  resolvePublicExerciseDetailWithGroup,
} from './public-exercise-catalog'

function legsRows(count: number, from = 0) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${String(from + index).padStart(8, '0')}-0000-0000-0000-000000000000`,
    name: `Leg exercise ${from + index}`,
    nameFr: `Exercice jambes ${from + index}`,
    muscleGroup: 'legs',
    equipment: 'barbell',
    contentStatus: 'ready',
  }))
}

/** RPC simulée : `total` fiches, découpées par `limit`/`offset`. */
function mockCatalog(total: number) {
  const all = legsRows(total)
  request.mockImplementation(async (_query: string, variables: { limit: number; offset: number }) => ({
    list_public_exercises: { value: all.slice(variables.offset, variables.offset + variables.limit) },
  }))
}

beforeEach(() => {
  request.mockReset()
})

describe('legacyExerciseSlugs', () => {
  it('keeps resolving the english-name slug once a french name exists', () => {
    expect(
      legacyExerciseSlugs({ id: 'abcd1234-0000-0000-0000-000000000000', name: 'Hanging Leg Raise' }),
    ).toEqual(['hanging-leg-raise', 'hanging-leg-raise-abcd1234'])
  })
})

describe('collectCatalogPages', () => {
  it('enchaîne les pages tant qu’elles sont pleines', async () => {
    const fetchPage = vi.fn(async (offset: number, limit: number) =>
      Array.from({ length: Math.max(0, Math.min(limit, 5 - offset)) }, (_, index) => offset + index),
    )

    await expect(collectCatalogPages(fetchPage, 2)).resolves.toEqual([0, 1, 2, 3, 4])
    expect(fetchPage.mock.calls).toEqual([
      [0, 2],
      [2, 2],
      [4, 2],
    ])
  })

  it('fait une requête de plus quand le total tombe juste sur une page, puis s’arrête', async () => {
    const fetchPage = vi.fn(async (offset: number) => (offset === 0 ? [1, 2] : []))

    await expect(collectCatalogPages(fetchPage, 2)).resolves.toEqual([1, 2])
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })

  it('respecte le garde-fou du nombre de pages', async () => {
    const fetchPage = vi.fn(async () => [1, 2])

    await expect(collectCatalogPages(fetchPage, 2, 3)).resolves.toHaveLength(6)
    expect(fetchPage).toHaveBeenCalledTimes(3)
  })
})

describe('fetchAllPublicExerciseCatalog', () => {
  it('renvoie toutes les fiches d’un groupe au-delà d’une page (pas seulement 100 ou 200)', async () => {
    mockCatalog(PUBLIC_CATALOG_PAGE_SIZE + 79)

    const rows = await fetchAllPublicExerciseCatalog({ muscleGroup: 'legs' })

    expect(rows).toHaveLength(279)
    expect(request).toHaveBeenCalledTimes(2)
    expect(request.mock.calls.map((call) => call[1])).toEqual([
      { muscleGroup: 'legs', exerciseId: null, limit: 200, offset: 0 },
      { muscleGroup: 'legs', exerciseId: null, limit: 200, offset: 200 },
    ])
    expect(new Set(rows.map((row) => row.catalogSlug)).size).toBe(279)
  })

  it('résout une fiche située après la première page', async () => {
    mockCatalog(279)

    const { exercise, group } = await resolvePublicExerciseDetailWithGroup(
      'jambes',
      'exercice-jambes-250',
    )

    expect(exercise?.name).toBe('Leg exercise 250')
    expect(group).toHaveLength(279)
  })
})
