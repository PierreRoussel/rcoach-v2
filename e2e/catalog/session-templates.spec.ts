import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('catalogue modèles de séance', () => {
  test('index public modeles-seance', async ({ page }) => {
    await page.goto('/modeles-seance')
    await prepareStablePage(page)

    await expect(
      page.getByRole('heading', { level: 1, name: /modèles de séance/i }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: /full body débutant/i })).toBeVisible()
  })

  test('fiche SEO détail par slug', async ({ page }) => {
    await page.goto('/modeles-seance/full-body-debutant-30')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: /full body débutant/i })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /exercices/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /utiliser dans l'app/i })).toBeVisible()
  })

  test('app sessions : tuile Catalogue entre Mes modèles et Planning, ouvre la modale plein écran', async ({
    page,
  }, testInfo) => {
    test.skip(!account, 'Pas de .local/test-account.md')

    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    const headings = page.getByRole('heading', { level: 2 })
    const mine = headings.filter({ hasText: /^Mes modèles$/ })
    const catalog = headings.filter({ hasText: /^Catalogue$/ })
    const planning = headings.filter({ hasText: /^Planning$/ })
    await expect(catalog).toBeVisible()

    const top = async (locator: typeof catalog) => (await locator.boundingBox())!.y
    expect(await top(mine)).toBeLessThan(await top(catalog))
    expect(await top(catalog)).toBeLessThan(await top(planning))

    const tile = page.locator('[data-slot="card"]').filter({ has: catalog })
    await tile.getByRole('button', { name: 'Ouvrir' }).click()

    const dialog = page.getByRole('dialog', { name: 'Catalogue' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: /ajouter/i }).first()).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(page.viewportSize()!.height - 1)
    await page.screenshot({ path: testInfo.outputPath('catalog-dialog.png') })

    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await expect(dialog).toBeHidden()
    await expect(tile).toHaveScreenshot('sessions-catalog-tile.png', { mask: [tile.locator('p')] })
  })
})
