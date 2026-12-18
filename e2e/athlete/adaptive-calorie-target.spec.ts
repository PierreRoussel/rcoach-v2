import { expect, test, type Page } from '@playwright/test'

import {
  loginWithLocalAccount,
  readLocalTestAccount,
  suppressTrialReminders,
  userIdFromAuthorization,
} from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Objectif poids : carte « Ajuster mon objectif » (objectif calorique adaptatif, Premium).
 * Abonnement, objectif, pesées, journal et réglages nutrition sont simulés ; l'enregistrement
 * de la nouvelle cible est intercepté : le compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()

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

type Scenario = {
  /** Jours de diète saisis (les plus récents). */
  loggedDays: number
  kcalPerDay: number
  /** Variation de poids (kg/semaine, négatif = perte). */
  kgPerWeek: number
}

async function mockAdaptiveData(page: Page, scenario: Scenario) {
  const state = { target: scenario.kcalPerDay, upserts: [] as number[] }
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
    if (query.includes('query GetWeightGoal')) {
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
      const weight_entries = Array.from({ length: 11 }, (_, index) => {
        const ago = 20 - index * 2
        return {
          id: `e2e-weight-${ago}`,
          user_id: userId,
          weight_kg: 80 - (scenario.kgPerWeek / 7) * ago,
          logged_at: daysAgo(ago).toISOString(),
          source: 'manual',
        }
      })
      await route.fulfill({ json: { data: { weight_entries } } })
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

test.describe('objectif poids : objectif calorique adaptatif', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip objectif adaptatif')
  test.use({ viewport: { width: 390, height: 844 } })

  test('perte trop rapide : la carte explique, propose +150 kcal et l’acceptation enregistre la cible', async ({ page }, testInfo) => {
    await suppressTrialReminders(page)
    // 1 500 kcal/j et −1,5 kg/sem : dépense ≈ 3 150 kcal, proposition bornée à 1 650.
    const state = await mockAdaptiveData(page, { loggedDays: 21, kcalPerDay: 1500, kgPerWeek: -1.5 })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/goals')
    await dismissAccountDialogs(page)

    const card = page.getByTestId('adaptive-calorie-target')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(card.getByRole('heading', { name: 'Ajuster mon objectif' })).toBeVisible()
    await expect(card.getByTestId('adaptive-calorie-target-explanation')).toContainText(
      'vous avez mangé en moyenne 1 500 kcal par jour',
    )
    await expect(card.getByTestId('adaptive-calorie-target-explanation')).toContainText('−1,5 kg par semaine')
    await expect(card.getByTestId('adaptive-calorie-target-proposal')).toContainText('(−0,5 kg/sem)')
    await expect(card.getByTestId('adaptive-calorie-target-proposal')).toContainText('1 650 kcal')
    await expect(card).toContainText('pas un avis médical')
    await card.scrollIntoViewIfNeeded()
    await card.screenshot({ path: testInfo.outputPath('adaptive-calorie-target-suggest.png') })

    await card.getByRole('button', { name: /Accepter 1\s650 kcal/ }).click()
    await expect(card.getByTestId('adaptive-calorie-target-cooldown')).toContainText(
      'Objectif ajusté à 1 650 kcal',
    )
    expect(state.upserts).toEqual([1650])
  })

  test('pas assez de données : la carte guide sans rien proposer', async ({ page }, testInfo) => {
    await suppressTrialReminders(page)
    const state = await mockAdaptiveData(page, { loggedDays: 9, kcalPerDay: 2000, kgPerWeek: -0.5 })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/goals')
    await dismissAccountDialogs(page)

    const card = page.getByTestId('adaptive-calorie-target')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(card.getByTestId('adaptive-calorie-target-insufficient')).toContainText(
      'Pas encore assez de données (9 jours sur 14)',
    )
    await expect(card).toContainText('Notez tous vos repas pendant encore 5 jours.')
    await expect(card.getByRole('button', { name: /Accepter/ })).toHaveCount(0)
    expect(state.upserts).toEqual([])
    await card.screenshot({ path: testInfo.outputPath('adaptive-calorie-target-insufficient.png') })
  })
})
