import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('Séances coach côté athlète', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('liste par coach, aperçu lecture seule avec « Démarrer »', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    await prepareStablePage(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions')
    await dismissAccountDialogs(page)

    const section = page.getByTestId('coach-sessions')
    test.skip((await section.count()) === 0, 'Compte de test sans programme coach')

    const row = section.getByTestId('coach-session-row').first()
    await expect(row).toBeVisible()
    await expect(section.getByRole('button', { name: /Modifier|Supprimer|Dupliquer/ })).toHaveCount(0)

    await row.click()
    await expect(page.getByTestId('coach-session-preview')).toBeVisible()
    await expect(page.getByText('Séance définie par votre coach.', { exact: false })).toBeVisible()
  })
  test('les séances coach apparaissent dans le Planning', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    await prepareStablePage(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions')
    await dismissAccountDialogs(page)
    const rows = page.getByTestId('coach-session-row')
    test.skip((await rows.count()) === 0, 'Compte de test sans programme coach')
    const title = (await rows.first().locator('p').first().textContent())?.trim() ?? ''

    await page.goto('/app/planning')
    await dismissAccountDialogs(page)
    await expect(page.getByText('Chargement du calendrier...')).toHaveCount(0)
    await page.getByRole('button', { name: new RegExp(String(new Date().getDate())) }).first().click().catch(() => undefined)
    await expect(page.getByText(title).first()).toBeAttached()
  })
})
