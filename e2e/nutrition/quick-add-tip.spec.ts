import { expect, test } from '@playwright/test'

import { enableTips, loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'

/** Conseil « ajout rapide » : affiché sur les résultats de recherche, masqué après « Compris ». */
const account = readLocalTestAccount()

test.describe('ajout d’aliment : conseil ajout rapide', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip conseil ajout rapide')
  test.use({ viewport: { width: 390, height: 844 } })

  test('affiché une fois puis mémorisé', async ({ page }) => {
    await page.route(/openfoodfacts\.org|\/api\/off/, (route) =>
      route.fulfill({ json: { products: [], hits: [] } }),
    )
    await enableTips(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/diet/add?mealType=breakfast')
    await dismissAccountDialogs(page)

    await page.locator('#food-search').fill('œuf')
    const tip = page.getByTestId('tip-diet-quick-add')
    await expect(tip).toBeVisible({ timeout: 20_000 })
    await tip.getByRole('button', { name: 'Compris' }).click()
    await expect(tip).toHaveCount(0)

    await page.reload()
    await page.locator('#food-search').fill('œuf')
    await expect(page.getByText('Résultats pour « œuf »')).toBeVisible()
    await expect(page.locator('button[title]').first()).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('tip-diet-quick-add')).toHaveCount(0)
  })
})
