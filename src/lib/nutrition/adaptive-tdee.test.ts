import { subDays } from 'date-fns'
import { describe, expect, it } from 'vitest'

import {
  estimateMaintenance,
  linearSlope,
  splitIncompleteDays,
  theilSenSlope,
  type IntakeEntry,
  type WeighInEntry,
} from './adaptive-tdee'
import { toDateKey } from './dates'

const NOW = new Date('2026-12-18T12:00:00')

function meals(days: number, kcal: (daysAgo: number) => number): IntakeEntry[] {
  return Array.from({ length: days }, (_, i) => ({
    logged_date: toDateKey(subDays(NOW, i)),
    calories: kcal(i),
  }))
}

function weights(days: number, every: number, kg: (daysAgo: number) => number): WeighInEntry[] {
  const out: WeighInEntry[] = []
  for (let i = 0; i < days; i += every) {
    out.push({ weight_kg: kg(i), logged_at: subDays(NOW, i).toISOString() })
  }
  return out
}

describe('splitIncompleteDays', () => {
  it('écarte les jours très en dessous de la médiane ou sous 600 kcal', () => {
    const { complete, incomplete } = splitIncompleteDays(
      new Map([
        ['2026-12-01', 2200],
        ['2026-12-02', 2100],
        ['2026-12-03', 900], // < 50 % de la médiane (2 100)
        ['2026-12-04', 2300],
        ['2026-12-05', 450], // < 600 kcal
      ]),
    )
    expect([...complete.keys()]).toEqual(['2026-12-01', '2026-12-02', '2026-12-04'])
    expect(incomplete).toEqual(['2026-12-03', '2026-12-05'])
  })

  it('garde un petit gabarit régulier (1 300 kcal/j)', () => {
    const { complete, incomplete } = splitIncompleteDays(
      new Map([
        ['2026-12-01', 1300],
        ['2026-12-02', 1250],
        ['2026-12-03', 1350],
      ]),
    )
    expect(complete.size).toBe(3)
    expect(incomplete).toEqual([])
  })
})

describe('theilSenSlope', () => {
  it('égale la régression sur une droite parfaite', () => {
    const points = Array.from({ length: 8 }, (_, x) => ({ x, y: 80 - 0.1 * x }))
    expect(theilSenSlope(points)).toBeCloseTo(-0.1, 6)
    expect(linearSlope(points).slope).toBeCloseTo(-0.1, 6)
  })

  it('résiste à une pesée aberrante, contrairement à la régression', () => {
    const points = Array.from({ length: 10 }, (_, x) => ({ x, y: 80 - 0.05 * x }))
    points[9] = { x: 9, y: points[9].y + 2 } // rétention d'eau
    expect(theilSenSlope(points)).toBeCloseTo(-0.05, 3)
    expect(linearSlope(points).slope).toBeGreaterThan(-0.02)
  })
})

describe('estimateMaintenance (options)', () => {
  it('applique la fenêtre et les seuils demandés', () => {
    const est = estimateMaintenance(
      meals(30, () => 2300),
      weights(30, 3, () => 70),
      NOW,
      { windowDays: 21, minLoggedDays: 14, minWeighIns: 4, minWeighSpanDays: 10 },
    )
    expect(est.status).toBe('ok')
    if (est.status !== 'ok') return
    expect(est.windowDays).toBe(21)
    expect(est.loggedDays).toBe(21)
    expect(est.maintenance).toBe(2300)
  })

  it('exclut les jours incomplets de l’apport moyen et les compte à part', () => {
    const est = estimateMaintenance(
      meals(42, (i) => (i % 7 === 0 ? 400 : 2400)),
      weights(42, 3, () => 75),
      NOW,
    )
    expect(est.status).toBe('ok')
    if (est.status !== 'ok') return
    expect(est.avgIntake).toBe(2400)
    expect(est.incompleteDays).toBe(6)
    expect(est.loggedDays).toBe(36)
  })

  it('renvoie l’étalement des pesées quand il est insuffisant', () => {
    const est = estimateMaintenance(
      meals(42, () => 2000),
      weights(6, 1, () => 70),
      NOW,
    )
    expect(est.status).toBe('insufficient')
    if (est.status !== 'insufficient') return
    expect(est.weighIns).toBe(6)
    expect(est.weighSpanDays).toBe(5)
    expect(est.reasons[0]).toContain('Pesées étalées sur 5 jours')
  })
})
