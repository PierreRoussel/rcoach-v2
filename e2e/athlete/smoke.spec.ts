import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { freezeClock, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('athlete smoke', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip smoke auth')

  test('post-login /app visual', async ({ page }) => {
    // L'accueil affiche la date, la diète et la prochaine séance du jour.
    await freezeClock(page)
    await loginWithLocalAccount(page, account!)
    await prepareStablePage(page)
    await expect(page).toHaveScreenshot('athlete-app-home.png', {
      fullPage: true,
    })
  })
})
