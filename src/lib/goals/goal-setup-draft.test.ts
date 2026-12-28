import { describe, expect, it } from 'vitest'

import {
  clearGoalSetupDraft,
  GOAL_SETUP_DRAFT_PREFIX,
  parseMetricInput,
  readGoalSetupDraft,
  writeGoalSetupDraft,
} from '@/lib/goals/goal-setup-draft'
import { USER_SCOPED_LOCAL_STORAGE_PREFIXES } from '@/lib/auth/sign-out'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

const draft = {
  form: {
    sex: 'female' as const,
    age: '41',
    heightCm: '182',
    weightKg: '72,5',
    activityLevel: 'light' as const,
    dailyCalories: '2050',
    macroDistribution: { carbs: 40, protein: 30, fat: 30 },
    mealDistribution: { breakfast: 20, lunch: 35, snack: 10, dinner: 35 },
  },
  caloriesKey: 'k',
  targetWeight: '68',
  goalStep: 1,
}

describe('goal-setup-draft', () => {
  it('rend la saisie au même compte seulement, jusqu’à son effacement', () => {
    const storage = memoryStorage()
    writeGoalSetupDraft('a', draft, storage, 1000)
    expect(readGoalSetupDraft('a', storage, 2000)).toEqual({ ...draft, savedAt: 1000 })
    expect(readGoalSetupDraft('b', storage, 2000)).toBeNull()
    clearGoalSetupDraft('a', storage)
    expect(readGoalSetupDraft('a', storage, 2000)).toBeNull()
  })

  it('ignore un brouillon de plus de 7 jours ou illisible', () => {
    const storage = memoryStorage()
    writeGoalSetupDraft('a', draft, storage, 0)
    expect(readGoalSetupDraft('a', storage, 8 * 24 * 3_600_000)).toBeNull()
    storage.setItem(`${GOAL_SETUP_DRAFT_PREFIX}a`, '{"form":{}}')
    expect(readGoalSetupDraft('a', storage)).toBeNull()
    storage.setItem(`${GOAL_SETUP_DRAFT_PREFIX}a`, 'pas du json')
    expect(readGoalSetupDraft('a', storage)).toBeNull()
  })

  it('est purgé à la déconnexion', () => {
    expect(USER_SCOPED_LOCAL_STORAGE_PREFIXES).toContain(GOAL_SETUP_DRAFT_PREFIX)
  })

  it('lit la virgule du clavier français', () => {
    expect(parseMetricInput('72,5')).toBe(72.5)
    expect(parseMetricInput(' 72.5 ')).toBe(72.5)
    expect(parseMetricInput('')).toBeNaN()
  })
})
