import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { freezeClock, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('auth cold start / session restore', () => {
  test('unauthenticated /app redirects to login without Something went wrong', async ({
    page,
  }) => {
    await page.goto('/app')
    await page.waitForURL(/\/auth\/login/, { timeout: 30_000 })
    await expect(page.getByText('Something went wrong')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible()
  })

  test('logged-in reload keeps /app without error screen', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md — skip session reload')

    // Capture de l'accueil : contenu daté (« Jeudi 17 décembre », diète du jour…).
    await freezeClock(page)
    await loginWithLocalAccount(page, account!)
    await page.waitForURL(/\/app(\/|$)/, { timeout: 45_000 })

    await page.reload()
    await page.waitForURL(/\/app(\/|$)/, { timeout: 45_000 })
    await expect(page.getByText('Something went wrong')).toHaveCount(0)

    await prepareStablePage(page)
    await expect(page).toHaveScreenshot('auth-session-reload.png', {
      fullPage: true,
    })
  })
})
