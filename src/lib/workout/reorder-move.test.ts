import { describe, expect, it } from 'vitest'

import { moveTargetIndex, reorderAnnouncement } from './reorder-move'

describe('moveTargetIndex', () => {
  it('monte et descend d’un cran', () => {
    expect(moveTargetIndex(2, -1, 4)).toBe(1)
    expect(moveTargetIndex(2, 1, 4)).toBe(3)
  })

  it('ne sort pas de la liste', () => {
    expect(moveTargetIndex(0, -1, 4)).toBeNull()
    expect(moveTargetIndex(3, 1, 4)).toBeNull()
    expect(moveTargetIndex(5, -1, 4)).toBeNull()
  })
})

describe('reorderAnnouncement', () => {
  it('donne la nouvelle position', () => {
    expect(reorderAnnouncement('Squat', 2, 5)).toBe('Squat : position 2 sur 5')
  })
})
