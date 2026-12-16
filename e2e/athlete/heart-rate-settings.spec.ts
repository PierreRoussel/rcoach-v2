import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('profil : FC max', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip FC max auth')
  test.use({ viewport: { width: 390, height: 844 } })

  test('validation puis FC max résolue affichée', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/profile/settings')
    await prepareStablePage(page)

    const card = page.getByTestId('heart-rate-settings')
    await expect(card).toBeVisible()
    await expect(card.getByLabel('Année de naissance')).toBeVisible()
    await expect(page.getByTestId('resolved-max-heart-rate')).toContainText('bpm')

    // Validation côté client : aucune requête envoyée.
    await card.getByLabel('FC max (bpm, optionnel)').fill('50')
    await card.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(card).toContainText('FC max attendue entre 100 et 240 bpm.')
  })
})
