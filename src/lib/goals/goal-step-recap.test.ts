import { describe, expect, it } from 'vitest'

import type { WeightEntry } from '@/lib/graphql/operations'
import { buildGoalPath, countReachedGoalSteps } from '@/lib/goals/goal-path'
import { buildGoalStepRecap, checkGoalSteps } from '@/lib/goals/goal-step-recap'
import type { WeightGoal } from '@/lib/goals/weight-goal'

const NOW = new Date('2026-12-28T12:00:00')

function goal(currentKg: number, overrides: Partial<WeightGoal> = {}): WeightGoal {
  return {
    user_id: 'u1',
    target_weight_kg: 72,
    start_weight_kg: 80,
    current_weight_kg: currentKg,
    goal_type: 'lose',
    last_milestone_step: 0,
    projected_completion_at: null,
    projection_computed_at: null,
    projection_weekly_rate_kg: null,
    created_at: '2026-11-30T12:00:00',
    updated_at: '2026-11-30T12:00:00',
    ...overrides,
  }
}

const pathAt = (kg: number, entries: WeightEntry[] = [], overrides: Partial<WeightGoal> = {}) =>
  buildGoalPath(goal(kg, overrides), entries, null, NOW)!

const entry = (logged_at: string, weight_kg: number) =>
  ({ id: logged_at, user_id: 'u1', logged_at, weight_kg, source: 'manual' }) as WeightEntry

describe('checkGoalSteps', () => {
  // Étapes : 78, 76, 74, 72.
  it('mémorise sans annoncer au premier passage et pour un nouvel objectif', () => {
    expect(checkGoalSteps(pathAt(75.9), 'g1', null)).toEqual({ action: 'store', reached: 2 })
    expect(checkGoalSteps(pathAt(75.9), 'g2', { goalKey: 'g1', reached: 0 })).toEqual({
      action: 'store',
      reached: 2,
    })
  })

  it('annonce une nouvelle étape, une seule fois malgré les oscillations', () => {
    expect(checkGoalSteps(pathAt(76), 'g1', { goalKey: 'g1', reached: 1 })).toEqual({
      action: 'announce',
      reached: 2,
      previouslyReached: 1,
    })
    const stored = { goalKey: 'g1', reached: 2 }
    expect(checkGoalSteps(pathAt(76.4), 'g1', stored).action).toBe('none')
    expect(checkGoalSteps(pathAt(75.8), 'g1', stored).action).toBe('none')
  })

  it('laisse la cible à son propre écran', () => {
    expect(checkGoalSteps(pathAt(72), 'g1', { goalKey: 'g1', reached: 3 })).toEqual({
      action: 'store',
      reached: 4,
    })
  })

  it('compte les mêmes étapes que le chemin', () => {
    for (const kg of [81, 80, 78, 75.9, 72]) {
      expect(countReachedGoalSteps(goal(kg))).toBe(
        pathAt(kg).steps.filter((step) => step.reached).length,
      )
    }
  })
})

describe('buildGoalStepRecap', () => {
  it('résume la première étape depuis le départ', () => {
    const entries = [
      entry('2026-11-01T08:00:00', 82),
      entry('2026-12-08T08:00:00', 79),
      entry('2026-12-28T08:00:00', 78),
    ]
    const recap = buildGoalStepRecap(pathAt(78, entries), entries, 1, 0)!
    expect(recap).toMatchObject({
      position: 1,
      total: 4,
      days: 28,
      changeKg: 2,
      weeklyPaceKg: 0.5,
      weighIns: 2,
      isLossTooFast: false,
    })
  })

  it('part de l’étape précédente quand il y en a une', () => {
    const entries = [entry('2026-12-14T12:00:00', 78)]
    const recap = buildGoalStepRecap(pathAt(76, entries), entries, 2, 1)!
    expect(recap.from.toDateString()).toBe('Mon Dec 14 2026')
    expect(recap.changeKg).toBe(2)
  })

  it('signale une perte trop rapide, mais ni les premiers jours ni en prise de masse', () => {
    expect(buildGoalStepRecap(pathAt(74), [], 3, 0)!.isLossTooFast).toBe(true)
    const recent = { created_at: '2026-12-24T12:00:00' }
    const first = buildGoalStepRecap(pathAt(78, [], recent), [], 1, 0)!
    expect(first).toMatchObject({ isLossTooFast: false, weeklyPaceKg: null })
    const gain = { goal_type: 'gain' as const, start_weight_kg: 70, target_weight_kg: 80 }
    expect(buildGoalStepRecap(pathAt(76, [], gain), [], 3, 0)!.isLossTooFast).toBe(false)
  })
})
