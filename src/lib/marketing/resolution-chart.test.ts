import { describe, expect, it } from 'vitest'

import { buildChartGeometry } from '@/lib/marketing/resolution-chart'
import { simulateWeightLoss } from '@/lib/marketing/resolution-simulator'

describe('buildChartGeometry', () => {
  it('place le départ en bas à gauche et l’objectif en haut à droite, même en baisse', () => {
    const sim = simulateWeightLoss({ currentKg: 80, lossKg: 8, pace: 'equilibre' }, new Date(2026, 11, 21))!
    const geo = buildChartGeometry(sim, 320, 150)
    expect(geo.linePath.startsWith('M8.0 138.0')).toBe(true)
    expect(geo.end.x).toBeCloseTo(312)
    expect(geo.end.y).toBeCloseTo(12)
    expect(geo.targetY).toBeCloseTo(12)
    expect(geo.milestones.length).toBe(sim.milestones.filter((m) => m.week < sim.weeks).length)
  })
})
