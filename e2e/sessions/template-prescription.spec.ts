import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('Modèle : champs de prescription', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('fourchette sous la colonne reps, tempo édité dans le tiroir de la série', async ({ page }) => {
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

    await expect(page.getByTestId('set-target-reps').first()).toHaveText('8–12')
    await expect(page.getByRole('button', { name: "Plus d'options" })).toHaveCount(0)

    await page.getByRole('button', { name: 'Options série 1' }).first().click()
    await page.getByLabel('Tempo série 1').fill('3010')
    await page.getByLabel('% 1RM série 1').fill('150')
    await expect(page.getByText('Entre 20 et 110 %.')).toBeVisible()
    await page.getByLabel('% 1RM série 1').fill('75')
    await page.keyboard.press('Escape')

    await expect(page.getByTestId('set-prescription-extras').first()).toHaveText('Tempo 3010')
    await expect(page.getByTestId('set-target-weight').first()).toHaveText('75 % 1RM')

    await page.getByLabel('Consignes').first().fill('Pause 1 s en bas')
    await expect(page.getByLabel('Consignes').first()).toHaveValue('Pause 1 s en bas')
  })
})
