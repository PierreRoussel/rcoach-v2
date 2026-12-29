import type { Page } from '@playwright/test'

import { userIdFromAuthorization } from './auth'
import { NHOST_GRAPHQL_URL } from './stable'

const DAY_MS = 86_400_000

export type WeightGoalScenario = {
  startKg: number
  currentKg: number
  targetKg: number
  /** Objectif créé il y a N jours. */
  startedDaysAgo: number
  /** Arrivée projetée dans N jours. */
  arrivalInDays: number
  /** Abonnement simulé ; absent = abonnement réel du compte de test. */
  tier?: 'free' | 'premium'
}

/**
 * Objectif de poids, pesées hebdomadaires, mensurations et réglages nutrition simulés. Toute
 * mutation GraphQL est interceptée : le compte de test n'est jamais modifié.
 */
export async function mockWeightGoal(page: Page, scenario: WeightGoalScenario) {
  const now = Date.now()
  const iso = new Date(now).toISOString()
  const { startKg, currentKg, targetKg, startedDaysAgo } = scenario
  const weights = []
  for (let ago = startedDaysAgo; ago > 0; ago -= 7) {
    // Petite oscillation : une vraie courbe n'est jamais droite.
    const wobble = ago === startedDaysAgo ? 0 : Math.sin(ago) * 0.35
    const progress = (startedDaysAgo - ago) / startedDaysAgo
    weights.push({ ago, weight_kg: startKg + (currentKg - startKg) * progress + wobble })
  }
  weights.push({ ago: 0, weight_kg: currentKg })

  /** Pesées notées pendant le test. */
  const added: Record<string, unknown>[] = []

  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const request = route.request()
    const query = ((request.postDataJSON() as { query?: string } | null) ?? {}).query ?? ''
    const user_id = userIdFromAuthorization(await request.headerValue('authorization')) ?? 'me'
    const timestamps = { created_at: '2026-01-01T00:00:00Z', updated_at: iso }
    const reply = (data: Record<string, unknown>) => route.fulfill({ json: { data } })

    if (
      scenario.tier &&
      (query.includes('GetMySubscription') || query.includes('reconcile_my_subscription'))
    ) {
      const subscriptions =
        scenario.tier === 'free'
          ? []
          : [
              {
                id: 'sub-e2e',
                user_id,
                tier: 'premium',
                status: 'active',
                billing_period: 'monthly',
                current_period_end: '2099-01-01T00:00:00Z',
                provider: 'stripe',
                provider_ref: null,
                trial_consumed_at: null,
                ...timestamps,
              },
            ]
      await reply({ subscriptions, reconcile_my_subscription: subscriptions })
      return
    }
    if (query.includes('mutation InsertWeightEntry')) {
      const { variables } = request.postDataJSON() as {
        variables?: { object?: { weight_kg: number; source: string } }
      }
      const entry = {
        id: `e2e-weight-new-${added.length}`,
        user_id,
        weight_kg: variables?.object?.weight_kg ?? currentKg,
        logged_at: new Date().toISOString(),
        source: variables?.object?.source ?? 'manual',
      }
      added.unshift(entry)
      await reply({ insert_weight_entries_one: entry })
      return
    }
    if (query.includes('query GoalStepActivity')) {
      await reply({
        workouts: Array.from({ length: 11 }, (_, index) => ({ id: `e2e-workout-${index}` })),
        meal_log_entries: Array.from({ length: 24 }, (_, index) => ({
          logged_date: new Date(now - index * DAY_MS).toISOString().slice(0, 10),
        })),
      })
      return
    }
    if (/^\s*mutation\b/.test(query)) {
      await reply({})
      return
    }
    if (query.includes('query GetWeightGoal')) {
      await reply({
        weight_goals_by_pk: {
          user_id,
          target_weight_kg: targetKg,
          start_weight_kg: startKg,
          goal_type: targetKg < startKg ? 'lose' : 'gain',
          last_milestone_step: 100,
          projected_completion_at: new Date(now + scenario.arrivalInDays * DAY_MS).toISOString(),
          projection_computed_at: iso,
          projection_weekly_rate_kg: 0.5,
          created_at: new Date(now - startedDaysAgo * DAY_MS).toISOString(),
          updated_at: iso,
        },
      })
      return
    }
    if (query.includes('query GetUserMeasurements')) {
      await reply({
        user_measurements_by_pk: { user_id, sex: 'male', age: 32, height_cm: 180, waist_cm: null, ...timestamps },
      })
      return
    }
    if (query.includes('query ListWeightEntries')) {
      await reply({
        weight_entries: [
          ...added,
          ...weights.map(({ ago, weight_kg }) => ({
          id: `e2e-weight-${ago}`,
          user_id,
          weight_kg,
          logged_at: new Date(now - ago * DAY_MS).toISOString(),
          source: 'manual',
          })),
        ],
      })
      return
    }
    if (query.includes('query GetNutritionSettings')) {
      await reply({
        nutrition_settings_by_pk: {
          user_id,
          daily_calorie_target: targetKg < startKg ? 2100 : 3100,
          carbs_pct: 40,
          protein_pct: 30,
          fat_pct: 30,
          breakfast_pct: 25,
          lunch_pct: 35,
          snack_pct: 10,
          dinner_pct: 30,
          activity_level: 'moderate',
          calorie_adjustment: 0,
          tdee_calculated: null,
          onboarded_at: '2026-01-01T00:00:00Z',
          ...timestamps,
        },
      })
      return
    }
    await route.fallback()
  })
}
