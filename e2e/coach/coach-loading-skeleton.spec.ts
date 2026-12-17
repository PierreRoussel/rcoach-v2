import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

/** Tableau de bord coach : squelette à la forme de l'écran pendant le chargement, sans faux zéros. */
test.describe('chargement du tableau de bord coach', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('affiche un squelette puis le portefeuille', async ({ page }) => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      if (route.request().postData()?.includes('CoachPortfolio')) {
        await gate
      }
      await route.fallback()
    })

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')

    const skeleton = page.getByTestId('coach-page-skeleton')
    await expect(skeleton).toBeVisible({ timeout: 30_000 })
    await expect(skeleton).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByRole('heading', { name: 'Mes clients' })).toBeHidden()

    release()
    await expect(skeleton).toHaveCount(0, { timeout: 30_000 })
    await expect(page.getByRole('heading', { name: 'Mes clients' })).toBeVisible()
  })
})
