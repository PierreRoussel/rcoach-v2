import { describe, expect, it } from 'vitest'

import {
  CATALOG_PAGE_SIZE,
  exerciseDetailPaths,
  fetchAllGroupRows,
} from '../../../scripts/lib/exercise-catalog-paths.mjs'

describe('exerciseDetailPaths (prérendu des fiches exercices)', () => {
  it('suffixe un slug déjà pris dans le groupe, dans l’ordre renvoyé par la RPC', () => {
    const paths = exerciseDetailPaths([
      { id: 'c803bd65-2222', name: 'L-sit', name_fr: 'L-sit', muscle_group: 'back' },
      { id: 'dddddddd-3333', name: 'L-sit hold', name_fr: 'L-sit', muscle_group: 'back' },
      { id: 'eeeeeeee-4444', name: 'Pull-up', name_fr: null, muscle_group: 'back' },
    ])

    expect(paths).toEqual([
      '/exercices/dos/l-sit',
      '/exercices/dos/l-sit-dddddddd',
      '/exercices/dos/pull-up',
    ])
  })

  it('calcule chaque groupe séparément : même slug sans suffixe dans deux groupes', () => {
    const abs = exerciseDetailPaths([{ id: 'a-1', name: 'L-sit', name_fr: 'L-sit', muscle_group: 'abs' }])
    const back = exerciseDetailPaths([{ id: 'b-1', name: 'L-sit', name_fr: 'L-sit', muscle_group: 'back' }])

    expect([...abs, ...back]).toEqual(['/exercices/abdos/l-sit', '/exercices/dos/l-sit'])
  })

  it('ignore les groupes musculaires inconnus de l’app', () => {
    expect(exerciseDetailPaths([{ id: 'x', name: 'Stretch', muscle_group: 'mobility' }])).toEqual([])
  })
})

describe('fetchAllGroupRows (prérendu : toutes les pages d’un groupe)', () => {
  it('enchaîne les pages jusqu’à une page incomplète', async () => {
    const offsets: number[] = []
    const rows = await fetchAllGroupRows(async (offset) => {
      offsets.push(offset)
      return Array.from({ length: Math.min(CATALOG_PAGE_SIZE, 279 - offset) }, (_, index) => offset + index)
    })

    expect(rows).toHaveLength(279)
    expect(offsets).toEqual([0, 200])
  })
})
