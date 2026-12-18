import { expect, test, type Page } from '@playwright/test'

import {
  loginWithLocalAccount,
  readLocalTestAccount,
  suppressTrialReminders,
  userIdFromAuthorization,
} from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * SPEC-LEGAL-004 : mention « estimation » à côté de la projection de poids. Objectif,
 * pesée, mensurations et réglages nutrition simulés ; toute mutation GraphQL est
 * interceptée (le compte de test n'est jamais modifié).
 */
const account = readLocalTestAccount()

const ESTIMATE_NOTICE = 'Estimation, ne remplace pas l’avis d’un professionnel de santé.'

async function mockGoalWithProjection(page: Page) {
  const now = new Date()
  const iso = now.toISOString()
  const projected = new Date(now.getTime() + 120 * 24 * 3600_000).toISOString()

  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const request = route.request()
    const query = ((request.postDataJSON() as { query?: string } | null) ?? {}).query ?? ''
    const userId = userIdFromAuthorization(await request.headerValue('authorization')) ?? 'me'

    if (/^\s*mutation\b/.test(query)) {
      await route.fulfill({ json: { data: {} } })
      return
    }
    if (query.includes('query GetWeightGoal')) {
      await route.fulfill({
        json: {
          data: {
            weight_goals_by_pk: {
              user_id: userId,
              target_weight_kg: 70,
              start_weight_kg: 80,
              goal_type: 'lose',
              last_milestone_step: 10,
              projected_completion_at: projected,
              projection_computed_at: iso,
              projection_weekly_rate_kg: 0.5,
              created_at: '2026-10-01T00:00:00Z',
              updated_at: iso,
            },
          },
        },
      })
      return
    }
    if (query.includes('query GetUserMeasurements')) {
      await route.fulfill({
        json: {
          data: {
            user_measurements_by_pk: {
              user_id: userId,
              sex: 'male',
              age: 32,
              height_cm: 180,
              waist_cm: null,
              created_at: '2026-01-01T00:00:00Z',
              updated_at: iso,
            },
          },
        },
      })
      return
    }
    if (query.includes('query ListWeightEntries')) {
      await route.fulfill({
        json: {
          data: {
            weight_entries: [{ id: 'e2e-weight', user_id: userId, weight_kg: 76, logged_at: iso, source: 'manual' }],
          },
        },
      })
      return
    }
    if (query.includes('query GetNutritionSettings')) {
      await route.fulfill({
        json: {
          data: {
            nutrition_settings_by_pk: {
              user_id: userId,
              daily_calorie_target: 2100,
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
              updated_at: iso,
            },
          },
        },
      })
      return
    }
    await route.fallback()
  })
}

test.describe('mentions « estimation » (SPEC-LEGAL-004)', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip mentions estimation')
  test.use({ viewport: { width: 390, height: 844 } })

  test('projection de poids : mention à côté de la date visée', async ({ page }) => {
    await suppressTrialReminders(page)
    await mockGoalWithProjection(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/goals')
    await dismissAccountDialogs(page)

    const projectionCard = page.locator('[data-slot="card"]').filter({ hasText: 'Projection basée sur votre plan' })
    await expect(projectionCard).toBeVisible({ timeout: 30_000 })
    await expect(projectionCard.getByTestId('estimate-notice')).toHaveText(ESTIMATE_NOTICE)
  })
})
