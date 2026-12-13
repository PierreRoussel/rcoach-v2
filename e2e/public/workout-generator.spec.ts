import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

test.describe('générateur entraînement', () => {
  test('formulaire → résultat → redirection inscription', async ({ page }) => {
    await page.goto('/generateur-entrainement')
    await prepareStablePage(page)

    await expect(
      page.getByRole('heading', { name: /modèle de séance vous correspond/i }),
    ).toBeVisible()

    await page.getByTestId('generator-age').fill('35')
    await page.getByTestId('generator-height').fill('178')
    await page.getByTestId('generator-weight').fill('80')
    await page.getByTestId('generator-goal').selectOption('remise_forme')
    await page.getByTestId('generator-focus').selectOption('full_body')
    await page.getByTestId('generator-submit').click()

    const primary = page.getByTestId('generator-result-primary')
    await expect(primary).toBeVisible()
    await expect(primary).toContainText(/full body|remise en forme/i)

    await page.getByTestId('generator-cta-primary').click()
    await expect(page).toHaveURL(/\/auth\/register/)

    const slug = await page.evaluate(() =>
      sessionStorage.getItem('rcoach-workout-generator-catalog-slug'),
    )
    expect(slug).toBeTruthy()

    await expect(page).toHaveScreenshot('workout-generator-register-cta.png', {
      fullPage: true,
    })
  })

  test('page prerender meta visible', async ({ page }) => {
    await page.goto('/generateur-entrainement')
    await prepareStablePage(page)
    await expect(page).toHaveTitle(/générateur/i)
  })
})