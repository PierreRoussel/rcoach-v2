import { expect, test, type Page } from '@playwright/test'

import {
  loginWithLocalAccount,
  readLocalTestAccount,
  suppressTrialReminders,
  userIdFromAuthorization,
} from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Garde-fous santé de l'assistant d'objectif poids (SPEC-LEGAL-004) : cible sous
 * un IMC de 18,5 refusée, cible calorique trop basse signalée. Profil, pesées et
 * réglages nutrition sont simulés ; toute mutation GraphQL est interceptée : le
 * compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()

async function mockLightProfile(page: Page) {
  const mutations: string[] = []
  const now = new Date().toISOString()

  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const request = route.request()
    const payload = (request.postDataJSON() as { query?: string } | null) ?? {}
    const query = payload.query ?? ''
    const userId = userIdFromAuthorization(await request.headerValue('authorization')) ?? 'me'

    if (/^\s*mutation\b/.test(query)) {
      mutations.push(query.match(/mutation\s+(\w+)/)?.[1] ?? 'mutation')
      await route.fulfill({ json: { data: {} } })
      return
    }
    if (query.includes('query GetWeightGoal')) {
      await route.fulfill({ json: { data: { weight_goals_by_pk: null } } })
      return
    }
    if (query.includes('query GetUserMeasurements')) {
      await route.fulfill({
        json: {
          data: {
            user_measurements_by_pk: {
              user_id: userId,
              sex: 'female',
              age: 30,
              height_cm: 170,
              waist_cm: null,
              created_at: '2026-01-01T00:00:00Z',
              updated_at: now,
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
            weight_entries: [
              { id: 'e2e-weight', user_id: userId, weight_kg: 58, logged_at: now, source: 'manual' },
            ],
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
              daily_calorie_target: 1900,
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
    await route.fallback()
  })

  return mutations
}

test.describe('objectif poids : garde-fous santé', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip garde-fous objectif poids')
  test.use({ viewport: { width: 390, height: 844 } })

  test('IMC bas refusé, puis perte trop rapide signalée', async ({ page }, testInfo) => {
    await suppressTrialReminders(page)
    const mutations = await mockLightProfile(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/goals')
    await dismissAccountDialogs(page)

    await page.getByRole('button', { name: 'Définir un objectif' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Poids actuel : 58,0 kg')

    // 1,70 m : 50 kg correspond à un IMC de 17,3 → refus bienveillant, renvoi vers un professionnel.
    await dialog.getByLabel('Poids cible (kg)').fill('50')
    const goalNotice = dialog.getByTestId('weight-goal-health-notice')
    await expect(goalNotice).toContainText('IMC sous 18,5')
    await expect(goalNotice).toContainText('au moins 53,5')
    await expect(goalNotice).toContainText('professionnel de santé')
    await expect(dialog.getByRole('button', { name: 'Continuer' })).toBeDisabled()
    await dialog.screenshot({ path: testInfo.outputPath('weight-goal-bmi-refused.png') })

    // Cible raisonnable : on peut continuer.
    await dialog.getByLabel('Poids cible (kg)').fill('56')
    await expect(goalNotice).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Continuer' }).click()

    // Étape 2 : cible saisie à la main trop basse → avertissement, sans blocage.
    const calories = dialog.getByRole('textbox').last()
    await calories.fill('1000')
    const calorieNotice = dialog.getByTestId('calorie-target-health-notice')
    await expect(calorieNotice.locator('[data-warning="below_floor"]')).toContainText(/1\s?200\skcal/)
    await expect(calorieNotice.locator('[data-warning="loss_too_fast"]')).toContainText(
      /plus de 1\s% de votre poids/,
    )
    await expect(calorieNotice).toContainText('professionnel de santé')
    await expect(dialog.getByRole('button', { name: 'Continuer' })).toBeEnabled()
    await dialog.screenshot({ path: testInfo.outputPath('weight-goal-loss-too-fast.png') })

    // Rien n'est enregistré tant que l'objectif n'est pas validé.
    expect(mutations.filter((name) => /Weight|Nutrition|Measurements/.test(name))).toEqual([])
  })
})
