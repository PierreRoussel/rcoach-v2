import { subDays } from 'date-fns'
import { describe, expect, it } from 'vitest'

import {
  buildBodySeries,
  dailyKcal,
  estimateBmr,
  estimateMaintenance,
  intakeForWeeklyChange,
  pearson,
} from './body-metrics'
import { dateKey, type InsightMeal, type InsightWeight } from './client-insights'

const NOW = new Date('2026-12-16T12:00:00')

function meals(days: number, kcal: (i: number) => number): InsightMeal[] {
  return Array.from({ length: days }, (_, i) => ({
    logged_date: dateKey(subDays(NOW, i)),
    calories: kcal(i),
  }))
}

function weights(days: number, every: number, kg: (daysAgo: number) => number): InsightWeight[] {
  const out: InsightWeight[] = []
  for (let i = 0; i < days; i += every) {
    out.push({ weight_kg: kg(i), logged_at: subDays(NOW, i).toISOString() })
  }
  return out
}

describe('dailyKcal', () => {
  it('ignore les jours dont le total vaut 0 kcal', () => {
    const map = dailyKcal([
      { logged_date: '2026-12-01', calories: 0 },
      { logged_date: '2026-12-02', calories: 1500 },
      { logged_date: '2026-12-02', calories: 500 },
      { logged_date: '2026-12-03', calories: null },
    ])
    expect([...map]).toEqual([['2026-12-02', 2000]])
  })
})

describe('buildBodySeries', () => {
  it('produit 7, 30 puis 12 buckets', () => {
    expect(buildBodySeries([], [], 'week', NOW)).toHaveLength(7)
    expect(buildBodySeries([], [], 'month', NOW)).toHaveLength(30)
    expect(buildBodySeries([], [], 'year', NOW)).toHaveLength(12)
  })

  it('moyenne mensuelle sur les seuls jours saisis', () => {
    const data = [
      { logged_date: '2026-12-01', calories: 2000 },
      { logged_date: '2026-12-02', calories: 0 },
      { logged_date: '2026-12-03', calories: 2400 },
    ]
    const dec = buildBodySeries(data, [], 'year', NOW).at(-1)!
    expect(dec.kcal).toBe(2200)
    expect(dec.loggedDays).toBe(2)
    expect(dec.days).toBe(16)
  })
})

describe('estimateMaintenance', () => {
  it('retrouve le maintien en déficit stable', () => {
    // 2 000 kcal/j, perte de 0,5 kg/sem. → maintien ≈ 2 000 + 550 = 2 550.
    const est = estimateMaintenance(
      meals(42, () => 2000),
      weights(42, 2, (ago) => 80 + (0.5 / 7) * ago),
      NOW,
    )
    expect(est.status).toBe('ok')
    if (est.status !== 'ok') return
    expect(est.maintenance).toBeGreaterThan(2500)
    expect(est.maintenance).toBeLessThan(2600)
    expect(est.weeklyChangeKg).toBeCloseTo(-0.5, 2)
    expect(est.confidence).toBe('high')
  })

  it('les jours à 0 kcal ne font pas baisser l’apport moyen', () => {
    const withZeros = estimateMaintenance(
      meals(42, (i) => (i % 3 === 0 ? 0 : 2200)),
      weights(42, 3, () => 75),
      NOW,
    )
    expect(withZeros.status).toBe('ok')
    if (withZeros.status !== 'ok') return
    expect(withZeros.avgIntake).toBe(2200)
    expect(withZeros.loggedDays).toBe(28)
    expect(withZeros.maintenance).toBe(2200)
  })

  it('signale des données insuffisantes', () => {
    const est = estimateMaintenance(meals(42, (i) => (i < 5 ? 2000 : 0)), weights(42, 21, () => 70), NOW)
    expect(est.status).toBe('insufficient')
    if (est.status !== 'insufficient') return
    expect(est.reasons).toHaveLength(2)
  })
})

describe('outils', () => {
  it('pearson', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1)
    expect(pearson([1, 2], [1, 2])).toBeNull()
  })

  it('apport pour une variation hebdo', () => {
    expect(intakeForWeeklyChange(2500, -0.5)).toBe(1950)
  })
})

describe('estimateBmr', () => {
  it('Mifflin-St Jeor', () => {
    const est = estimateBmr({ sex: 'male', age: 30, heightCm: 180, weightKg: 80 })
    expect(est).toMatchObject({ status: 'ok', bmr: 1780 })
  })

  it('liste les informations manquantes', () => {
    expect(estimateBmr({ sex: null, age: 30, heightCm: null, weightKg: 70 })).toEqual({
      status: 'missing',
      missing: ['sexe', 'taille'],
    })
  })
})
