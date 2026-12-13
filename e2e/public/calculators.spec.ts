import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

test.describe('public calculators', () => {
  test('hub lists BMR, DEJ and IMG tools', async ({ page }) => {
    await page.goto('/outils')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toContainText(/calculateurs/i)
    await expect(page.getByRole('link', { name: /Ouvrir le calculateur/i })).toHaveCount(3)

    await expect(page).toHaveScreenshot('calculators-hub.png', { fullPage: true })
  })

  test('BMR form shows result after submit', async ({ page }) => {
    await page.goto('/outils/bmr')
    await prepareStablePage(page)

    await page.getByLabel('Âge (ans)').fill('30')
    await page.getByLabel('Taille (cm)').fill('180')
    await page.getByLabel('Poids (kg)').fill('80')
    await page.getByRole('button', { name: /Calculer le BMR/i }).click()

    const result = page.getByTestId('calculator-result')
    await expect(result).toBeVisible()
    await expect(result).toContainText(/1\s?780|1780/)
    await expect(result).toContainText(/kcal/)

    await expect(page).toHaveScreenshot('calculator-bmr-result.png', { fullPage: true })
  })

  test('DEJ form shows maintenance calories', async ({ page }) => {
    await page.goto('/outils/dej')
    await prepareStablePage(page)

    await page.getByLabel('Poids (kg)').fill('80')
    await page.getByLabel('Taille (cm)').fill('180')
    await page.getByRole('button', { name: /Calculer la DEJ/i }).click()

    const result = page.getByTestId('calculator-result')
    await expect(result).toBeVisible()
    await expect(result).toContainText(/DEJ|Dépense énergétique/i)
    await expect(result).toContainText(/kcal/)
  })

  test('IMG form shows body fat estimate', async ({ page }) => {
    await page.goto('/outils/img')
    await prepareStablePage(page)

    await page.getByRole('button', { name: /Calculer l’IMG/i }).click()

    const result = page.getByTestId('calculator-result')
    await expect(result).toBeVisible()
    await expect(result).toContainText(/%/)
  })
})