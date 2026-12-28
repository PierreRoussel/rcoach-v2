import { subDays } from 'date-fns'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { IntakeEntry, WeighInEntry } from '@/lib/nutrition/adaptive-tdee'
import { toDateKey } from '@/lib/nutrition/dates'

import {
  ADAPTIVE_COOLDOWN_DAYS,
  adaptiveCooldownUntil,
  adaptiveMaxStepKcal,
  computeAdaptiveCalorieTarget,
  expectedWeeklyChangeLabel,
  formatWeeklyKg,
  readAdaptiveDecision,
  writeAdaptiveDecision,
} from './adaptive-calorie-target'

const NOW = new Date('2026-12-18T12:00:00')

function meals(days: number, kcal: (daysAgo: number) => number | null): IntakeEntry[] {
  const out: IntakeEntry[] = []
  for (let i = 0; i < days; i += 1) {
    const value = kcal(i)
    if (value != null) out.push({ logged_date: toDateKey(subDays(NOW, i)), calories: value })
  }
  return out
}

function weights(days: number, every: number, kg: (daysAgo: number) => number): WeighInEntry[] {
  const out: WeighInEntry[] = []
  for (let i = 0; i < days; i += every) {
    out.push({ weight_kg: kg(i), logged_at: subDays(NOW, i).toISOString() })
  }
  return out
}

/** Bruit pseudo-aléatoire reproductible dans [−1, 1]. */
function noise(seed: number) {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return (state / 2147483648) * 2 - 1
  }
}

/** Poids qui baisse de `kgPerWeek` (négatif = perte) : `daysAgo` jours avant aujourd'hui. */
function trend(todayKg: number, kgPerWeek: number) {
  return (daysAgo: number) => todayKg - (kgPerWeek / 7) * daysAgo
}

describe('computeAdaptiveCalorieTarget', () => {
  it('maintien : poids stable et apport régulier → cible cohérente, aucune proposition', () => {
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 2400),
      weights: weights(21, 2, () => 72),
      currentCalories: 2400,
      goalType: 'maintain',
      now: NOW,
    })
    expect(result.status).toBe('aligned')
    if (result.status !== 'aligned') return
    expect(result.observation.maintenance).toBe(2400)
    expect(result.observation.weeklyChangeKg).toBeCloseTo(0, 5)
    expect(result.delta).toBe(0)
  })

  it('perte au bon rythme : cible actuelle conservée', () => {
    // 2 000 kcal/j et −0,5 kg/sem → dépense ≈ 2 550 → cible pour −0,5 ≈ 2 000.
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 2000),
      weights: weights(21, 1, trend(80, -0.5)),
      currentCalories: 2000,
      goalType: 'lose',
      now: NOW,
    })
    expect(result.status).toBe('aligned')
    if (result.status !== 'aligned') return
    expect(result.observation.maintenance).toBe(2550)
    expect(result.observation.weeklyChangeKg).toBeCloseTo(-0.5, 2)
  })

  it('perte trop rapide : propose de manger plus, borné à +150 kcal', () => {
    // 1 500 kcal/j et −1,5 kg/sem → dépense ≈ 3 150 → cible idéale ≈ 2 600.
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 1500),
      weights: weights(21, 1, trend(85, -1.5)),
      currentCalories: 1500,
      goalType: 'lose',
      now: NOW,
    })
    expect(result.status).toBe('suggest')
    if (result.status !== 'suggest') return
    expect(result.observation.maintenance).toBe(3150)
    expect(result.idealCalories).toBe(2600)
    expect(result.suggestedCalories).toBe(1650)
    expect(result.capped).toBe(true)
  })

  it('plateau en perte : propose de baisser, borné à 10 % de la cible', () => {
    // 1 400 kcal/j, poids stable → dépense 1 400 → cible idéale 850 → plancher 1 200 (femme).
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 1400),
      weights: weights(21, 2, () => 64),
      currentCalories: 1400,
      goalType: 'lose',
      sex: 'female',
      now: NOW,
    })
    expect(result.status).toBe('suggest')
    if (result.status !== 'suggest') return
    expect(adaptiveMaxStepKcal(1400)).toBe(140)
    expect(result.idealCalories).toBe(1200)
    expect(result.suggestedCalories).toBe(1260)
    expect(result.capped).toBe(true)
  })

  it.each([
    ['female', 1200],
    ['male', 1500],
    [null, 1500],
  ] as const)('plancher calorique selon le sexe (%s → %i kcal)', (sex, floor) => {
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 1250),
      weights: weights(21, 2, () => 60),
      currentCalories: 1250,
      goalType: 'lose',
      sex,
      now: NOW,
    })
    expect(result.status).not.toBe('insufficient')
    if (result.status !== 'aligned' && result.status !== 'suggest') return
    expect(result.floorKcal).toBe(floor)
    expect(result.suggestedCalories).toBeGreaterThanOrEqual(floor)
    expect(result.idealCalories).toBe(floor)
  })

  it('perte visée bornée à 1 % du poids par semaine', () => {
    // 40 kg : la perte visée passe de −0,5 à −0,4 kg/sem.
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 2000),
      weights: weights(21, 2, () => 40),
      currentCalories: 2000,
      goalType: 'lose',
      sex: 'female',
      now: NOW,
    })
    if (result.status !== 'aligned' && result.status !== 'suggest') throw new Error(result.status)
    expect(result.goalWeeklyRateKg).toBeCloseTo(-0.4, 5)
    expect(result.idealCalories).toBe(1560)
  })

  it('prise de masse sans prise de poids : propose de manger plus', () => {
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 2800),
      weights: weights(21, 2, () => 75),
      currentCalories: 2800,
      goalType: 'gain',
      now: NOW,
    })
    expect(result.status).toBe('suggest')
    if (result.status !== 'suggest') return
    expect(result.goalWeeklyRateKg).toBe(0.25)
    expect(result.idealCalories).toBe(3080)
    expect(result.suggestedCalories).toBe(2950)
  })

  it('données bruitées : estimation proche de la vraie dépense', () => {
    // Vraie dépense 2 600 : 2 100 kcal/j en moyenne (±400) et −0,45 kg/sem (±0,5 kg d'eau).
    const kcalNoise = noise(7)
    const kgNoise = noise(42)
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 2100 + 400 * kcalNoise()),
      weights: weights(21, 1, (ago) => trend(78, -0.4545)(ago) + 0.5 * kgNoise()),
      currentCalories: 2100,
      goalType: 'lose',
      now: NOW,
    })
    expect(result.status === 'aligned' || result.status === 'suggest').toBe(true)
    if (result.status !== 'aligned' && result.status !== 'suggest') return
    expect(Math.abs(result.observation.maintenance - 2600)).toBeLessThan(350)
    expect(Math.abs(result.delta)).toBeLessThanOrEqual(150)
  })

  it('trous et jours incomplets : exclus du calcul de l’apport', () => {
    // Un jour sur cinq non saisi, un jour sur sept saisi à moitié (oubli du dîner).
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, (i) => (i % 5 === 0 ? null : i % 7 === 1 ? 700 : 2200)),
      weights: weights(21, 3, () => 70),
      currentCalories: 2200,
      goalType: 'maintain',
      now: NOW,
    })
    expect(result.status).toBe('aligned')
    if (result.status !== 'aligned') return
    expect(result.observation.avgIntake).toBe(2200)
    expect(result.observation.incompleteDays).toBe(2)
    expect(result.observation.loggedDays).toBe(14)
  })

  it('rétention d’eau en fin de fenêtre : la tendance reste celle de la perte', () => {
    // −0,5 kg/sem, mais les deux dernières pesées prennent +1,5 kg (repas salé, cycle).
    const base = trend(80, -0.5)
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 2000),
      weights: weights(21, 1, (ago) => base(ago) + (ago <= 1 ? 1.5 : 0)),
      currentCalories: 2000,
      goalType: 'lose',
      now: NOW,
    })
    expect(result.status === 'aligned' || result.status === 'suggest').toBe(true)
    if (result.status !== 'aligned' && result.status !== 'suggest') return
    expect(result.observation.weeklyChangeKg).toBeLessThan(-0.35)
    expect(Math.abs(result.delta)).toBeLessThanOrEqual(150)
  })

  it('pas assez de jours saisis : indique combien il en manque', () => {
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, (i) => (i < 9 ? 2000 : null)),
      weights: weights(21, 3, () => 70),
      currentCalories: 2000,
      goalType: 'lose',
      now: NOW,
    })
    expect(result).toMatchObject({
      status: 'insufficient',
      loggedDays: 9,
      requiredLoggedDays: 14,
      weighIns: 7,
    })
  })

  it('pas assez de pesées : indique combien il en manque', () => {
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 2000),
      weights: weights(21, 10, () => 70),
      currentCalories: 2000,
      goalType: 'lose',
      now: NOW,
    })
    expect(result).toMatchObject({ status: 'insufficient', weighIns: 3, requiredWeighIns: 4 })
  })

  it('dépense invraisemblable : aucune proposition', () => {
    // Journal très partiel mais régulier (800 kcal/j) et poids stable : dépense 800.
    const result = computeAdaptiveCalorieTarget({
      meals: meals(21, () => 800),
      weights: weights(21, 2, () => 70),
      currentCalories: 1800,
      goalType: 'lose',
      now: NOW,
    })
    expect(result.status).toBe('implausible')
  })
})

describe('décision et pause hebdomadaire', () => {
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('mémorise la décision par utilisateur', () => {
    writeAdaptiveDecision('u1', 'accepted', NOW)
    expect(readAdaptiveDecision('u1')).toEqual({ decision: 'accepted', decidedAt: NOW.toISOString() })
    expect(readAdaptiveDecision('u2')).toBeNull()
  })

  it('ignore une valeur illisible', () => {
    store.set('adaptive-calorie-target:u1', '{oops')
    expect(readAdaptiveDecision('u1')).toBeNull()
  })

  it('met la carte en pause une semaine', () => {
    const decision = { decision: 'dismissed' as const, decidedAt: NOW.toISOString() }
    expect(adaptiveCooldownUntil(decision, NOW)).not.toBeNull()
    expect(adaptiveCooldownUntil(decision, subDays(NOW, -(ADAPTIVE_COOLDOWN_DAYS - 1)))).not.toBeNull()
    expect(adaptiveCooldownUntil(decision, subDays(NOW, -ADAPTIVE_COOLDOWN_DAYS))).toBeNull()
    expect(adaptiveCooldownUntil(null, NOW)).toBeNull()
  })
})

describe('formatWeeklyKg', () => {
  it('formate en français avec signe', () => {
    expect(formatWeeklyKg(-0.5)).toBe('−0,5 kg/sem')
    expect(formatWeeklyKg(0.25)).toBe('+0,25 kg/sem')
    expect(formatWeeklyKg(0.01)).toBe('stable')
  })
})

describe('expectedWeeklyChangeLabel', () => {
  it('traduit une cible en variation de poids par semaine, arrondie à 100 g', () => {
    expect(expectedWeeklyChangeLabel(2890, 2050)).toBe('≈\u00a0−0,8\u00a0kg/sem')
    expect(expectedWeeklyChangeLabel(2550, 2000)).toBe('≈\u00a0−0,5\u00a0kg/sem')
    expect(expectedWeeklyChangeLabel(2550, 2880)).toBe('≈\u00a0+0,3\u00a0kg/sem')
    expect(expectedWeeklyChangeLabel(2550, 2520)).toBe('≈\u00a0stable')
  })
})
