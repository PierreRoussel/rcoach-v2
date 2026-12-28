import { subDays } from 'date-fns'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { toDateKey } from '@/lib/nutrition/dates'

import { adaptiveGoalType } from './adaptive-calorie-target'
import {
  isMetabolismCheckDue,
  metabolismAnnouncementKey,
  readMetabolismAnnouncement,
  resolveMetabolismInsight,
  writeMetabolismAnnouncement,
} from './metabolism-announcement'

const NOW = new Date('2026-12-28T12:00:00')

const meals = (days: number, kcal: number) =>
  Array.from({ length: days }, (_, i) => ({ logged_date: toDateKey(subDays(NOW, i)), calories: kcal }))

/** Pesées tous les 2 jours, la dernière il y a `lastAgo` jours. */
const weights = (kgPerWeek: number, lastAgo = 0) =>
  Array.from({ length: 11 }, (_, i) => 20 - i * 2)
    .filter((ago) => ago >= lastAgo)
    .map((ago) => ({
      weight_kg: 80 - (kgPerWeek / 7) * ago,
      logged_at: subDays(NOW, ago).toISOString(),
    }))

const announced = (daysAgo: number, maintenance: number) => ({
  announcedAt: subDays(NOW, daysAgo).toISOString(),
  maintenance,
})

const base = {
  meals: meals(21, 2000),
  weights: weights(-0.5),
  currentCalories: 2000,
  goal: { goal_type: 'lose' as const, current_weight_kg: 80, target_weight_kg: 70 },
  announcement: null,
  decision: null,
  now: NOW,
}

describe('resolveMetabolismInsight', () => {
  it('assez de données : annonce la dépense estimée', () => {
    const insight = resolveMetabolismInsight(base)
    expect(insight).toMatchObject({ status: 'aligned', hasGoal: true, previousMaintenance: null })
    expect(insight?.observation.maintenance).toBe(2550)
  })

  it('perte trop rapide : annonce avec une nouvelle cible', () => {
    const insight = resolveMetabolismInsight({ ...base, weights: weights(-1) })
    expect(insight).toMatchObject({ status: 'suggest', suggestedCalories: 2150 })
  })

  it('journal insuffisant ou estimation peu fiable : pas d’annonce', () => {
    expect(resolveMetabolismInsight({ ...base, meals: meals(10, 2000) })).toBeNull()
    const noisy = weights(-0.5).map((entry, i) => ({
      ...entry,
      weight_kg: entry.weight_kg + (i % 2 ? 2 : -2),
    }))
    expect(resolveMetabolismInsight({ ...base, weights: noisy })).toBeNull()
  })

  it('sans objectif de poids : estimation annoncée, sans proposition de cible', () => {
    expect(resolveMetabolismInsight({ ...base, goal: null })).toMatchObject({ hasGoal: false })
  })

  it('objectif atteint : vise le maintien, pas une perte supplémentaire', () => {
    const goal = { goal_type: 'lose' as const, current_weight_kg: 70, target_weight_kg: 70 }
    expect(adaptiveGoalType(goal)).toBe('maintain')
    expect(resolveMetabolismInsight({ ...base, goal })).toMatchObject({
      goalWeeklyRateKg: 0,
      suggestedCalories: 2150,
    })
  })

  it('nouvelle annonce après 14 jours seulement s’il y a du neuf', () => {
    expect(resolveMetabolismInsight({ ...base, announcement: announced(13, 2200) })).toBeNull()
    expect(resolveMetabolismInsight({ ...base, announcement: announced(14, 2500) })).toBeNull()
    expect(resolveMetabolismInsight({ ...base, announcement: announced(14, 2200) })).toMatchObject({
      previousMaintenance: 2200,
    })
    expect(
      resolveMetabolismInsight({
        ...base,
        weights: weights(-1),
        announcement: announced(14, 3100),
      }),
    ).toMatchObject({ status: 'suggest' })
  })
})

describe('isMetabolismCheckDue', () => {
  const check = { weights: weights(-0.5), announcement: null, decision: null, now: NOW }

  it('demande une pesée récente et des pesées assez étalées', () => {
    expect(isMetabolismCheckDue(check)).toBe(true)
    expect(isMetabolismCheckDue({ ...check, weights: weights(-0.5, 8) })).toBe(false)
    expect(isMetabolismCheckDue({ ...check, weights: weights(-0.5).slice(-4) })).toBe(false)
    expect(isMetabolismCheckDue({ ...check, weights: [] })).toBe(false)
  })

  it('attend une pesée postérieure à la dernière annonce', () => {
    const input = { ...check, weights: weights(-0.5, 4), now: NOW }
    expect(isMetabolismCheckDue({ ...input, announcement: announced(15, 2500) })).toBe(true)
    const later = new Date('2027-01-08T12:00:00')
    expect(
      isMetabolismCheckDue({ ...check, announcement: announced(0, 2500), now: later }),
    ).toBe(false)
  })

  it('respecte la pause d’une semaine après une décision', () => {
    const decidedAt = subDays(NOW, 3).toISOString()
    expect(isMetabolismCheckDue({ ...check, decision: { decision: 'accepted', decidedAt } })).toBe(false)
  })
})

describe('dernière annonce', () => {
  beforeEach(() => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('est mémorisée par compte et ignore une valeur illisible', () => {
    writeMetabolismAnnouncement('a', 2550, NOW)
    expect(readMetabolismAnnouncement('a')).toEqual({ announcedAt: NOW.toISOString(), maintenance: 2550 })
    expect(readMetabolismAnnouncement('b')).toBeNull()
    localStorage.setItem(metabolismAnnouncementKey('a'), '{"announcedAt":"x"}')
    expect(readMetabolismAnnouncement('a')).toBeNull()
  })
})
