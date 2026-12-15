import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('Modèle : champs de prescription', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('fourchette importée affichée en chip, tempo édité via « Plus d’options »', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    await prepareStablePage(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions/import')
    await dismissAccountDialogs(page)

    await page.getByRole('button', { name: /Texte/ }).click()
    await page.getByTestId('import-text-input').fill('Jambes\nSquat 3x8-12 @80kg')
    await page.getByRole('button', { name: 'Analyser' }).click()
    await page.getByTestId('import-continue').click()
    await expect(page.locator('input[value="Jambes"]')).toBeVisible()

    const firstChips = page.getByTestId('set-prescription-chips').first()
    await expect(firstChips).toContainText('8–12')

    await page.getByRole('button', { name: "Plus d'options" }).first().click()
    await page.getByLabel('Tempo série 1').fill('3010')
    await expect(firstChips).toContainText('Tempo 3010')

    await page.getByLabel('% 1RM série 1').fill('150')
    await expect(page.getByText('Entre 20 et 110 %.')).toBeVisible()

    await page.getByLabel('Consignes').first().fill('Pause 1 s en bas')
    await expect(page.getByLabel('Consignes').first()).toHaveValue('Pause 1 s en bas')
  })
})
