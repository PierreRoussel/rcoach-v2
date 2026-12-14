import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach program builder', () => {
  test('unauthenticated wizard redirects to login', async ({ page }) => {
    await page.goto('/coach/programs/new')
    await expect(page).toHaveURL(/\/auth\/login/)
  })

  test('wizard uses library + multi-month calendar instead of week dropdowns', async ({
    page,
  }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { name: 'Nouveau programme' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Toutes' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Catalogue RCoach' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Programme' })).toBeVisible()

    await expect(page.getByRole('button', { name: 'Créer' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Client' })).toBeVisible()
    await expect(page.getByLabel('Programmation multi-mois')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Jour sélectionné' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Chaque semaine' })).toBeVisible()

    await expect(page.locator('select').filter({ hasText: 'Ajouter…' })).toHaveCount(0)
    await expect(page.getByText('Semaine 12')).toHaveCount(0)

    await expect(page.getByRole('button', { name: 'Publier le programme' })).toBeVisible()

    await expect(page).toHaveScreenshot('coach-program-wizard.png', {
      fullPage: true,
    })
  })
})
