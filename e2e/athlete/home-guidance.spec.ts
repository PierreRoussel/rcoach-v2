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

  test('calories : chiffre animé jusqu’à la valeur réelle, immédiat en reduced-motion', async ({
    page,
  }) => {
    await loginWithLocalAccount(page, account!)

    const headline = (reduced: boolean) =>
      page.evaluate((r) => {
        const progress = document.querySelector('[role="progressbar"][aria-label="Calories consommées"]')
        const block = progress?.closest('section')
        const shown = block?.querySelector('span[aria-hidden="true"]')?.textContent ?? null
        const real = block?.querySelector('.sr-only')?.textContent ?? null
        return { shown, real, r }
      }, reduced)

    // Animation (la config e2e est en reduced-motion par défaut) : la valeur affichée
    // finit par rejoindre la valeur annoncée.
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/app')
    const bar = page.getByRole('progressbar', { name: 'Calories consommées' })
    const configured = await bar
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!configured, 'Objectifs non configurés sur le compte de test')
    await expect.poll(async () => {
      const { shown, real } = await headline(false)
      return shown !== null && shown === real
    }, { timeout: 5_000 }).toBe(true)

    // Reduced-motion : valeur finale dès le premier rendu.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await expect(bar).toBeVisible({ timeout: 20_000 })
    const { shown, real } = await headline(true)
    expect(shown).toBe(real)
  })
})
