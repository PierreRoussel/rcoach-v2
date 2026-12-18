import { describe, expect, it } from 'vitest'

import { expandMountedIndices, setsAreEqual } from '@/components/sessions/swipeable-tab-mount'

describe('expandMountedIndices', () => {
  it('au chargement, seul l’onglet affiché est monté (pas ses voisins)', () => {
    expect([...expandMountedIndices(new Set(), 1, 3, false)]).toEqual([1])
  })

  it('après une interaction, l’onglet affiché et ses voisins sont montés', () => {
    expect([...expandMountedIndices(new Set([1]), 1, 3, true)].sort()).toEqual([0, 1, 2])
  })

  it('reste dans les bornes et conserve les onglets déjà montés', () => {
    expect([...expandMountedIndices(new Set([2]), 0, 3, true)].sort()).toEqual([0, 1, 2])
    expect([...expandMountedIndices(new Set(), 2, 3, true)].sort()).toEqual([1, 2])
  })
})

describe('setsAreEqual', () => {
  it('compare le contenu, pas l’ordre', () => {
    expect(setsAreEqual(new Set([1, 2]), new Set([2, 1]))).toBe(true)
    expect(setsAreEqual(new Set([1]), new Set([1, 2]))).toBe(false)
    expect(setsAreEqual(new Set([1, 3]), new Set([1, 2]))).toBe(false)
  })
})
