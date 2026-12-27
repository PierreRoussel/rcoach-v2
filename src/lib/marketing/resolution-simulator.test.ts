import { describe, expect, it } from 'vitest'

import {
  MAX_SIMULATION_WEEKS,
  simulateComeback,
  simulateStrength,
  simulateWeightLoss,
} from '@/lib/marketing/resolution-simulator'

const START = new Date(2026, 11, 21)

describe('simulateWeightLoss', () => {
  it('atteint la cible au rythme équilibré (≈ 0,7 %/sem.)', () => {
    const sim = simulateWeightLoss({ currentKg: 80, lossKg: 8, pace: 'equilibre' }, START)!
    expect(sim.weeks).toBe(15)
    expect(sim.points.at(-1)!.value).toBe(72)
    expect(sim.targetDate.getTime()).toBeGreaterThan(START.getTime())
    expect(sim.milestones.at(-1)!.week).toBe(15)
    expect(sim.stats.find((s) => s.label === 'Déficit / jour')!.value).toBe('≈ 620 kcal')
  })

  it('un rythme plus rapide raccourcit le délai', () => {
    const doux = simulateWeightLoss({ currentKg: 90, lossKg: 10, pace: 'doux' }, START)!
    const rapide = simulateWeightLoss({ currentKg: 90, lossKg: 10, pace: 'rapide' }, START)!
    expect(rapide.weeks).toBeLessThan(doux.weeks)
  })

  it('refuse un objectif irréaliste (> 30 % du poids)', () => {
    expect(simulateWeightLoss({ currentKg: 60, lossKg: 25, pace: 'rapide' }, START)).toBeNull()
  })
})

describe('simulateStrength', () => {
  it('un débutant progresse plus vite qu’un confirmé', () => {
    const base = { lift: 'bench' as const, currentKg: 60, gainKg: 10, sessionsPerWeek: 3 }
    const novice = simulateStrength({ ...base, experience: 'debutant' }, START)!
    const advanced = simulateStrength({ ...base, experience: 'confirme' }, START)!
    expect(novice.weeks).toBeLessThan(advanced.weeks)
    expect(novice.points.at(-1)!.value).toBe(70)
  })

  it('affiche les séances et le gain moyen, sans classement', () => {
    const sim = simulateStrength(
      { lift: 'bench', currentKg: 60, gainKg: 20, experience: 'debutant', sessionsPerWeek: 3 },
      START,
    )!
    expect(sim.stats[0]).toEqual({ label: 'Séances', value: String(sim.weeks * 3) })
    expect(sim.stats[1]).toEqual({ label: 'En moyenne par mois', value: expect.stringMatching(/^\+[\d,]+ kg$/) })
    expect(JSON.stringify(sim.stats)).not.toContain('%')
  })

  it('renvoie null si la cible dépasse l’horizon de simulation', () => {
    const sim = simulateStrength(
      { lift: 'deadlift', currentKg: 250, gainKg: 100, experience: 'confirme', sessionsPerWeek: 1 },
      START,
    )
    expect(sim).toBeNull()
  })
})

describe('simulateComeback', () => {
  it('une longue pause et un objectif muscle allongent le délai', () => {
    const quick = simulateComeback(
      { inactivity: 'moins_6_mois', focus: 'forme', sessionsPerWeek: 3, minutes: 45 },
      START,
    )!
    const long = simulateComeback(
      { inactivity: 'jamais', focus: 'muscle', sessionsPerWeek: 2, minutes: 20 },
      START,
    )!
    expect(quick.weeks).toBeLessThan(long.weeks)
    expect(long.weeks).toBeLessThanOrEqual(MAX_SIMULATION_WEEKS)
  })

  it('courbe 0 → 100 % et jalons ordonnés', () => {
    const sim = simulateComeback(
      { inactivity: 'plus_2_ans', focus: 'tonifier', sessionsPerWeek: 3, minutes: 30 },
      START,
    )!
    expect(sim.points[0]!.value).toBe(0)
    expect(sim.points.at(-1)!.value).toBe(100)
    const weeks = sim.milestones.map((m) => m.week)
    expect([...weeks].sort((a, b) => a - b)).toEqual(weeks)
    expect(sim.stats).toEqual([
      { label: 'Séances', value: String(sim.weeks * 3) },
      { label: 'Temps total', value: `${Math.round((sim.weeks * 3 * 30) / 60)} h` },
    ])
  })

  it('refuse une fréquence hors choix', () => {
    expect(
      simulateComeback({ inactivity: 'jamais', focus: 'forme', sessionsPerWeek: 7, minutes: 30 }, START),
    ).toBeNull()
  })
})
