import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('Séance coach : cible prévue visible en séance', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('démarrer une séance coach affiche « Prévu … » en gris', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    await prepareStablePage(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions')
    await dismissAccountDialogs(page)

    const rows = page.getByTestId('coach-session-row')
    test.skip((await rows.count()) === 0, 'Compte de test sans programme coach')

    await rows.first().click()
    await page.getByRole('button', { name: 'Démarrer' }).last().click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await expect(page.getByTestId('exercise-prescribed-target').first()).toContainText('Prévu')
  })
})
