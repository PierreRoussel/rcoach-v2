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
    // SPEC-LEGAL-004 : mention « estimation » à côté de la masse grasse estimée.
    await expect(result).toContainText('Estimation, ne remplace pas l’avis d’un professionnel de santé.')
  })

  test('DEJ page explains the formula, activity multipliers and FAQ', async ({ page }) => {
    await page.goto('/outils/dej')
    await prepareStablePage(page)

    const method = page.getByTestId('calculator-method')
    await expect(method.getByRole('heading', { level: 2, name: 'Comment est-ce calculé ?' })).toBeVisible()
    await expect(method.getByText('DEJ = BMR × coefficient d’activité')).toBeVisible()
    const table = method.getByRole('table')
    await expect(table.getByRole('row')).toHaveCount(6)
    await expect(table).toContainText('1,375')
    await expect(page.getByTestId('calculator-method-example')).toContainText('1,55')
    await expect(method.getByRole('link', { name: /Maintien calorique/ })).toHaveAttribute(
      'href',
      '/blog/maintien-calorique-estimation',
    )

    const faqJsonLd = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((nodes) => nodes.map((node) => node.textContent ?? '').join('\n'))
    expect(faqJsonLd).toContain('"FAQPage"')
    expect(faqJsonLd).toContain('Comment la DEJ est-elle calculée ?')
  })

  test('IMG page shows the Deurenberg worked example', async ({ page }) => {
    await page.goto('/outils/img')
    await prepareStablePage(page)

    const method = page.getByTestId('calculator-method')
    await expect(method).toContainText('1,2 × IMC + 0,23 × âge')
    await expect(page.getByTestId('calculator-method-example')).toContainText('24,49')
    await expect(method.getByRole('table')).toHaveCount(0)
  })

  test('BMR page is described as a free web calculator and links the other tools', async ({ page }) => {
    await page.goto('/outils/bmr')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    const jsonLd = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((nodes) => nodes.map((node) => JSON.parse(node.textContent ?? 'null')))
    const app = jsonLd.flat().find((entry) => entry?.['@type'] === 'WebApplication')
    expect(app).toMatchObject({
      url: expect.stringMatching(/\/outils\/bmr$/),
      isAccessibleForFree: true,
      offers: { price: '0', priceCurrency: 'EUR' },
    })

    const method = page.getByTestId('calculator-method')
    await expect(method.getByRole('link', { name: /Calculateur DEJ/ })).toHaveAttribute('href', '/outils/dej')
    await expect(method.getByRole('link', { name: /masse grasse/ })).toHaveAttribute('href', '/outils/img')
  })
})
