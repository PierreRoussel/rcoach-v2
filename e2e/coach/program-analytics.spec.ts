import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach : analytics d’un programme', () => {
  test('route protégée : redirige vers la connexion', async ({ page }) => {
    await page.goto('/coach/programs/00000000-0000-0000-0000-000000000000/analytics')
    await expect(page).toHaveURL(/\/auth\/login/)
  })

  test('le bouton Analytics du builder ouvre la page analytics (et pas le builder)', async ({
    page,
  }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs')
    await dismissAccountDialogs(page)

    const programLink = page.locator('a[href^="/coach/programs/"]:not([href$="/new"])').first()
    test.skip((await programLink.count()) === 0, 'Aucun programme sur le compte coach')
    await programLink.click()

    await page.getByRole('link', { name: 'Analytics' }).click()
    await expect(page).toHaveURL(/\/coach\/programs\/[^/]+\/analytics$/)
    await expect(page.getByText('Analytics programme')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Groupes musculaires / semaine' })).toBeVisible()
  })
})
