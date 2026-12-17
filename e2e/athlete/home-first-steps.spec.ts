import { expect, test, type Page } from '@playwright/test'

import { enableTips, loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Accueil : checklist « Premiers pas » d'un nouvel utilisateur. Les données sont simulées
 * (objectifs non configurés, aucune séance) : le compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()

async function mockNewAthlete(page: Page, { hasMeal }: { hasMeal: boolean }) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    if (query.includes('query GetNutritionSettings')) {
      await route.fulfill({ json: { data: { nutrition_settings_by_pk: null } } })
      return
    }
    if (query.includes('query GetMyLastCompletedWorkout')) {
      await route.fulfill({ json: { data: { workouts: [] } } })
      return
    }
    if (query.includes('query HasAnyMealLogEntry')) {
      await route.fulfill({
        json: { data: { meal_log_entries: hasMeal ? [{ id: 'e2e-meal' }] : [] } },
      })
      return
    }
    await route.fallback()
  })
}

test.describe('accueil : premiers pas', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip accueil')
  test.use({ viewport: { width: 390, height: 844 } })

  test('nouvel utilisateur : 3 étapes à faire, la première est l’étape courante', async ({ page }) => {
    await enableTips(page)
    await mockNewAthlete(page, { hasMeal: false })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app')

    const card = page.getByTestId('home-first-steps')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(card.getByRole('heading', { name: 'Premiers pas' })).toBeVisible()
    const steps = card.getByTestId('home-first-steps-list').locator('li')
    await expect(steps).toHaveCount(3)
    await expect(steps.nth(0)).toContainText('Configurer vos objectifs')
    await expect(steps.nth(0)).toHaveAttribute('aria-current', 'step')
    await expect(steps.nth(1)).toContainText('Ajouter votre premier repas')
    await expect(steps.nth(2)).toContainText('Terminer votre première séance')
    await expect(steps.nth(2).getByRole('link')).toHaveAttribute('href', '/app/sessions')
    await expect(card.locator('li[data-done="true"]')).toHaveCount(0)
  })

  test('repas déjà saisi : étape cochée, la suivante devient courante', async ({ page }) => {
    await enableTips(page)
    await mockNewAthlete(page, { hasMeal: true })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app')

    const card = page.getByTestId('home-first-steps')
    await expect(card).toBeVisible({ timeout: 30_000 })
    const steps = card.getByTestId('home-first-steps-list').locator('li')
    await expect(steps.nth(1)).toHaveAttribute('data-done', 'true')
    await expect(steps.nth(1)).toContainText('(fait)')
    await expect(steps.nth(0)).toHaveAttribute('aria-current', 'step')
    await expect(card).toContainText('Plus que 2 étapes sur 3.')
  })

  test('« Masquer » retire la carte, y compris après rechargement', async ({ page }) => {
    await enableTips(page)
    await mockNewAthlete(page, { hasMeal: false })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app')

    const card = page.getByTestId('home-first-steps')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await card.getByRole('button', { name: 'Masquer les premiers pas' }).click()
    await expect(card).toHaveCount(0)

    await page.reload()
    await expect(page.getByRole('heading', { name: /Diète aujourd/ })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByTestId('home-first-steps')).toHaveCount(0)
  })
})
