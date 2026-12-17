import { expect, test } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

/** Erreurs de champ reliées au champ (WCAG 3.3.1) et lien d'évitement absent hors espaces connectés. */
test.describe('calculateurs — erreurs accessibles', () => {
  test('un champ invalide annonce son message d’erreur', async ({ page }) => {
    await page.goto('/outils/bmr')
    await prepareStablePage(page)

    const age = page.getByLabel('Âge (ans)')
    await age.fill('')
    await page.getByRole('button', { name: /Calculer le BMR/i }).click()

    await expect(age).toHaveAttribute('aria-invalid', 'true')
    const describedBy = await age.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    const message = page.locator(`[id="${describedBy}"]`)
    await expect(message).toBeVisible()
    await expect(age).toHaveAccessibleDescription((await message.textContent()) ?? '')

    await age.fill('30')
    await page.getByLabel('Taille (cm)').fill('180')
    await page.getByLabel('Poids (kg)').fill('80')
    await page.getByRole('button', { name: /Calculer le BMR/i }).click()
    await expect(page.getByTestId('calculator-result')).toBeVisible()
    await expect(age).not.toHaveAttribute('aria-describedby', /.+/)
  })
})
