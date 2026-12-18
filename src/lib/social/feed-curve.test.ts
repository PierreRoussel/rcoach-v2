import { describe, expect, it } from 'vitest'

import { buildFeedCurve } from './feed-curve'

const point = (cumulative: number, isRecord = false) => ({ cumulative, hasWork: true, isRecord })

describe('buildFeedCurve', () => {
  it('pas de courbe sous 3 points (deux points isolés aux coins)', () => {
    expect(buildFeedCurve([point(0), point(2700)], 300, 60)).toBeNull()
  })

  it('ligne du coin bas gauche au coin haut droit, aire fermée en bas', () => {
    const curve = buildFeedCurve([point(0), point(1000), point(2000)], 300, 60)!
    expect(curve.linePath).toBe('M4 56 L150 30 L296 4')
    expect(curve.areaPath).toBe('M4 56 L150 30 L296 4 L296 60 L4 60 Z')
  })

  it('repères : records et dernier point seulement', () => {
    const curve = buildFeedCurve([point(0), point(500, true), point(800), point(1000)], 300, 60)!
    expect(curve.markers.map((marker) => [marker.isRecord, marker.isLast])).toEqual([
      [true, false],
      [false, true],
    ])
  })

  it('tonnage nul : courbe à plat, sans division par zéro', () => {
    const curve = buildFeedCurve([point(0), point(0), point(0)], 300, 60)!
    expect(curve.linePath).toBe('M4 56 L150 56 L296 56')
  })
})
