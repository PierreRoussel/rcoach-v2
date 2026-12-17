import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

/** Fiche client → « Nouvelle prescription » : recherche dans les modèles, CTA si aucun modèle. */
test.describe('choix du modèle de prescription', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  async function openPicker(page: Page) {
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')
    const detail = page.getByTestId('coach-client-detail-link').first()
    await expect(
      page.getByTestId('coach-client-row').first().or(page.getByTestId('coach-clients-empty')),
    ).toBeVisible({ timeout: 30_000 })
    test.skip((await detail.count()) === 0, 'Aucun client actif sur le compte coach')
    await detail.click()
    await page.getByTestId('coach-client-actions').getByRole('button', { name: 'Nouvelle prescription' }).click()
    return page.getByRole('dialog')
  }

  test('la recherche filtre les modèles', async ({ page }) => {
    const dialog = await openPicker(page)
    const search = dialog.getByRole('searchbox', { name: 'Rechercher un modèle' })
    await expect(search.or(dialog.getByTestId('prescription-picker-empty'))).toBeVisible({ timeout: 30_000 })
    test.skip((await search.count()) === 0, 'Aucun modèle coach sur le compte de test')
    await search.fill('zzz-aucun-modele-e2e')
    await expect(dialog.getByText('Aucun modèle ne correspond à « zzz-aucun-modele-e2e ».')).toBeVisible()
  })

  test('sans modèle : bouton « Créer un modèle » vers l’onglet modèles', async ({ page }) => {
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('ListMyWorkoutTemplates') && body.includes('"coach"')) {
        await route.fulfill({ json: { data: { workout_templates: [] } } })
        return
      }
      await route.fallback()
    })
    const dialog = await openPicker(page)
    const empty = dialog.getByTestId('prescription-picker-empty')
    await expect(empty).toBeVisible({ timeout: 30_000 })
    await empty.getByRole('link', { name: 'Créer un modèle' }).click()
    await expect(page).toHaveURL(/\/coach\/programs\?tab=modeles/)
  })
})
