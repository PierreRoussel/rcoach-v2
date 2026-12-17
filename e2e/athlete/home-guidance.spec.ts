import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Accueil : la carte Diète d'un compte sans objectifs propose « Configurer »
 * (et non « Ajouter »), sans faux état pendant le chargement.
 */
const account = readLocalTestAccount()

test.describe('accueil : guidage diète', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip accueil')
  test.use({ viewport: { width: 390, height: 844 } })

  test('objectifs non configurés : CTA « Configurer » vers le journal', async ({ page }) => {
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
      if (query.includes('GetNutritionSettings')) {
        // Réponse lente : l'état de chargement doit s'afficher, pas « Configurez… ».
        await new Promise((resolve) => setTimeout(resolve, 1_500))
        await route.fulfill({ json: { data: { nutrition_settings_by_pk: null } } })
        return
      }
      await route.continue()
    })

    await loginWithLocalAccount(page, account!)
    await page.goto('/app')

    await expect(page.getByTestId('home-diet-loading')).toBeVisible()
    await expect(page.getByText('Configurez vos objectifs pour suivre vos calories.')).toHaveCount(0)

    const configure = page.getByTestId('home-diet-configure')
    await expect(configure).toBeVisible({ timeout: 15_000 })
    await expect(configure).toHaveText(/Configurer/)
    await expect(configure).toHaveAttribute('href', /\/app\/diet/)
    await expect(page.getByRole('link', { name: /^Ajouter au/ })).toHaveCount(0)
    await expect(page.getByText('Configurez vos objectifs pour suivre vos calories.')).toBeVisible()
  })
})
