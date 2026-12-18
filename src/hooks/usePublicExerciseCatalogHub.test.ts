import { describe, expect, it } from 'vitest'

import { nextCatalogOffset } from './usePublicExerciseCatalogHub'

describe('nextCatalogOffset', () => {
  it('demande la page suivante après une page pleine', () => {
    const full = new Array(200).fill(0)
    expect(nextCatalogOffset(full, [full])).toBe(200)
    expect(nextCatalogOffset(full, [full, full])).toBe(400)
  })

  it('s’arrête après une page incomplète', () => {
    const full = new Array(200).fill(0)
    expect(nextCatalogOffset([1, 2], [full, [1, 2]])).toBeUndefined()
  })
})
