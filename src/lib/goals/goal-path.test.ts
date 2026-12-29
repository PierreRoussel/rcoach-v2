import { describe, expect, it } from 'vitest'

import type { WeightEntry } from '@/lib/graphql/operations'
import { buildGoalPath, buildGoalStepWeights, getGoalPathCopy } from '@/lib/goals/goal-path'
import type { GoalChartProjection, WeightGoal } from '@/lib/goals/weight-goal'

const NOW = new Date('2026-12-28T12:00:00')

function goal(overrides: Partial<WeightGoal> = {}): WeightGoal {
  return {
    user_id: 'u1',
    target_weight_kg: 72,
    start_weight_kg: 80,
    current_weight_kg: 77,
    goal_type: 'lose',
    last_milestone_step: 0,
    projected_completion_at: null,
    projection_computed_at: null,
    projection_weekly_rate_kg: null,
    created_at: '2026-11-16T08:00:00',
    updated_at: '2026-11-16T08:00:00',
    ...overrides,
  }
}

function entry(logged_at: string, weight_kg: number): WeightEntry {
  return { id: logged_at, user_id: 'u1', logged_at, weight_kg, source: 'manual' } as WeightEntry
}

const projection: GoalChartProjection = {
  projectedDate: new Date('2027-03-08T12:00:00'),
  weeklyRateKg: 0.5,
  isEstimate: false,
}

describe('buildGoalStepWeights', () => {
  it('place des poids ronds dans le sens de l’objectif, cible en dernier', () => {
    expect(buildGoalStepWeights(80, 72)).toEqual([78, 76, 74, 72])
    expect(buildGoalStepWeights(70, 74)).toEqual([71, 72, 73, 74])
  })

  it('écarte une étape collée au départ et garde au plus 5 étapes', () => {
    expect(buildGoalStepWeights(78.2, 72)[0]).toBe(76)
    for (const target of [79.7, 76.3, 71, 60, 45, 30]) {
      const steps = buildGoalStepWeights(80, target)
      expect(steps.length).toBeLessThanOrEqual(5)
      expect(steps.at(-1)).toBe(target)
    }
  })
})

describe('buildGoalPath', () => {
  it('va du départ à la cible, avec les étapes franchies et la prochaine', () => {
    const path = buildGoalPath(
      goal(),
      [
        entry('2026-10-01T08:00:00', 90),
        entry('2026-11-25T08:00:00', 79),
        entry('2026-11-27T08:00:00', 78.6),
        entry('2026-12-28T08:00:00', 77),
      ],
      projection,
      NOW,
    )!

    // La pesée d'avant l'objectif est ignorée, la semaine en cours est portée par le poids actuel.
    expect(path.past.map((point) => point.weight)).toEqual([80, 78.8, 77])
    expect(path.steps.map((step) => step.reached)).toEqual([true, false, false, false])
    expect(path.nextStep?.weight).toBe(76)
    expect(path.target.time).toBe(projection.projectedDate.getTime())
    // 1 kg sur les 5 restants : un cinquième du temps restant (10 semaines).
    expect(new Date(path.nextStep!.time).toDateString()).toBe('Mon Jan 11 2027')
    const times = path.steps.map((step) => step.time)
    expect([...times].sort((a, b) => a - b)).toEqual(times)
  })

  it('repart d’aujourd’hui quand la date visée est passée', () => {
    const path = buildGoalPath(
      goal(),
      [],
      { ...projection, projectedDate: new Date('2026-12-01T12:00:00') },
      NOW,
    )!
    expect(path.target.time - NOW.getTime()).toBe(10 * 7 * 86_400_000)
  })

  it('gère le premier jour, la prise de masse, l’objectif atteint et la conservation', () => {
    const firstDay = buildGoalPath(
      goal({ created_at: NOW.toISOString(), current_weight_kg: 80 }),
      [],
      projection,
      NOW,
    )!
    expect(firstDay.past).toHaveLength(1)

    const gain = buildGoalPath(
      goal({ goal_type: 'gain', start_weight_kg: 70, current_weight_kg: 72.4, target_weight_kg: 74 }),
      [],
      projection,
      NOW,
    )!
    expect(gain.steps.filter((step) => step.reached).map((step) => step.weight)).toEqual([71, 72])

    const reached = buildGoalPath(goal({ current_weight_kg: 71.8 }), [], null, NOW)!
    expect(reached.nextStep).toBeNull()
    expect(reached.target.time).toBeLessThanOrEqual(NOW.getTime())

    expect(buildGoalPath(goal({ goal_type: 'maintain' }), [], null, NOW)).toBeNull()
  })
})

describe('getGoalPathCopy', () => {
  const copyFor = (overrides: Partial<WeightGoal>) => {
    const value = goal(overrides)
    return getGoalPathCopy(buildGoalPath(value, [], projection, NOW)!, value)
  }

  it('annonce la prochaine étape et ce qui est déjà fait', () => {
    expect(copyFor({})).toEqual({
      headline: 'Plus que 1,0 kg avant 76,0 kg',
      encouragement: 'Déjà 3,0 kg sur 8,0 kg. Chaque étape compte.',
    })
    expect(copyFor({ current_weight_kg: 73 }).headline).toBe('Plus que 1,0 kg avant votre objectif')
    expect(copyFor({ current_weight_kg: 73 }).encouragement).toContain('Plus de la moitié')
  })

  it('reste neutre après une hausse et félicite à l’arrivée', () => {
    expect(copyFor({ current_weight_kg: 80.6 }).encouragement).toContain('Seule la tendance compte')
    expect(copyFor({ current_weight_kg: 72 }).headline).toBe('Objectif atteint, bravo !')
  })
})
