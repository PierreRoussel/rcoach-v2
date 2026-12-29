import type { Page } from '@playwright/test'

import { userIdFromAuthorization } from './auth'
import { NHOST_GRAPHQL_URL } from './stable'

const DAY_MS = 86_400_000

function dateKey(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function daysAgo(n: number) {
  const date = new Date(Date.now() - n * DAY_MS)
  date.setHours(8, 0, 0, 0)
  return date
}

export type AdaptiveScenario = {
  /** Jours de diète saisis (les plus récents). */
  loggedDays: number
  kcalPerDay: number
  /** Variation de poids (kg/semaine, négatif = perte). */
  kgPerWeek: number
  /** Dernière pesée il y a N jours (défaut : aujourd'hui). */
  lastWeighInDaysAgo?: number
  /** Sans objectif de poids défini. */
  withoutGoal?: boolean
  /** Cible calorique actuelle (défaut : l'apport quotidien). */
  target?: number
}

/**
 * Abonnement Premium, objectif, pesées, journal et réglages nutrition simulés pour l'objectif
 * calorique adaptatif. Les enregistrements sont interceptés : le compte de test n'est jamais modifié.
 */
export async function mockAdaptiveData(page: Page, scenario: AdaptiveScenario) {
  const lastWeighIn = scenario.lastWeighInDaysAgo ?? 0
  const state = {
    target: scenario.target ?? scenario.kcalPerDay,
    upserts: [] as number[],
    weights: Array.from({ length: 11 }, (_, index) => 20 - index * 2)
      .filter((ago) => ago >= lastWeighIn)
      .map((ago) => ({
        id: `e2e-weight-${ago}`,
        weight_kg: 80 - (scenario.kgPerWeek / 7) * ago,
        logged_at: daysAgo(ago).toISOString(),
        source: 'manual',
      })),
  }
  const now = new Date().toISOString()

  await page.route(/\/coach-invite-respond$/, async (route) => {
    await route.fulfill({ json: { coaches: [] } })
  })

  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const request = route.request()
    const payload = (request.postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null) ?? {}
    const query = payload.query ?? ''
    const userId = userIdFromAuthorization(await request.headerValue('authorization')) ?? 'me'

    if (query.includes('GetMySubscription') || query.includes('reconcile_my_subscription')) {
      const subscriptions = [
        {
          id: 'sub-e2e',
          user_id: userId,
          tier: 'premium',
          status: 'active',
          billing_period: 'monthly',
          current_period_end: '2099-01-01T00:00:00Z',
          provider: 'stripe',
          provider_ref: null,
          trial_consumed_at: null,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ]
      await route.fulfill({ json: { data: { subscriptions, reconcile_my_subscription: subscriptions } } })
      return
    }
    if (query.includes('query GetNutritionSettings')) {
      await route.fulfill({
        json: {
          data: {
            nutrition_settings_by_pk: {
              user_id: userId,
              daily_calorie_target: state.target,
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
              created_at: '2026-01-01T00:00:00Z',
              updated_at: now,
            },
          },
        },
      })
      return
    }
    if (query.includes('mutation UpsertNutritionSettings')) {
      const object = (payload.variables?.object ?? {}) as { daily_calorie_target?: number }
      if (typeof object.daily_calorie_target === 'number') {
        state.upserts.push(object.daily_calorie_target)
        state.target = object.daily_calorie_target
      }
      await route.fulfill({
        json: {
          data: {
            insert_nutrition_settings_one: {
              user_id: userId,
              daily_calorie_target: state.target,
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
              created_at: '2026-01-01T00:00:00Z',
              updated_at: new Date().toISOString(),
            },
          },
        },
      })
      return
    }
    // Toute autre écriture d'objectif (projection recalculée…) : interceptée elle aussi.
    if (/^\s*mutation\b[\s\S]*weight_goals/.test(query)) {
      await route.fulfill({ json: { data: { update_weight_goals_by_pk: null } } })
      return
    }
    if (query.includes('query GetWeightGoal')) {
      if (scenario.withoutGoal) {
        await route.fulfill({ json: { data: { weight_goals_by_pk: null } } })
        return
      }
      await route.fulfill({
        json: {
          data: {
            weight_goals_by_pk: {
              user_id: userId,
              target_weight_kg: 70,
              start_weight_kg: 86,
              goal_type: 'lose',
              last_milestone_step: 100,
              projected_completion_at: null,
              projection_computed_at: null,
              projection_weekly_rate_kg: null,
              created_at: new Date(Date.now() - 60 * DAY_MS).toISOString(),
              updated_at: new Date(Date.now() - 60 * DAY_MS).toISOString(),
            },
          },
        },
      })
      return
    }
    if (query.includes('query ListWeightEntries')) {
      const weight_entries = state.weights.map((entry) => ({ ...entry, user_id: userId }))
      await route.fulfill({ json: { data: { weight_entries } } })
      return
    }
    if (query.includes('mutation InsertWeightEntry')) {
      const object = (payload.variables?.object ?? {}) as { weight_kg: number; source: string }
      const entry = {
        id: `e2e-weight-new-${state.weights.length}`,
        weight_kg: object.weight_kg,
        logged_at: new Date().toISOString(),
        source: object.source,
      }
      state.weights.push(entry)
      await route.fulfill({
        json: { data: { insert_weight_entries_one: { ...entry, user_id: userId } } },
      })
      return
    }
    if (query.includes('query ListMealLogEntriesForHints')) {
      const meal_log_entries = Array.from({ length: scenario.loggedDays }, (_, ago) => ({
        id: `e2e-meal-${ago}`,
        user_id: userId,
        logged_date: dateKey(daysAgo(ago)),
        meal_type: 'lunch',
        food_id: null,
        custom_name: 'Repas e2e',
        quantity_g: 100,
        servings: 1,
        calories: scenario.kcalPerDay,
        carbs_g: 0,
        protein_g: 0,
        fat_g: 0,
        food: null,
      }))
      await route.fulfill({ json: { data: { meal_log_entries } } })
      return
    }
    await route.fallback()
  })

  return state
}

/** Annonce « métabolisme estimé » déjà vue : elle recouvrirait l'écran testé. */
export async function suppressMetabolismAnnouncement(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = Storage.prototype.getItem
    Storage.prototype.getItem = function (key: string) {
      if (key.startsWith('metabolism-announcement:')) {
        return JSON.stringify({ announcedAt: new Date().toISOString(), maintenance: 2500 })
      }
      return original.call(this, key)
    }
  })
}
