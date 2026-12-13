import { devices, expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

/**
 * Parcours web qui mappe les captures App Review (iPhone).
 * Le binaire iOS se compile sur un Mac ; ces screenshots documentent les écrans à fournir
 * dans App Store Connect (login SIWA, inscription, confidentialité, paywall, home).
 */
const account = readLocalTestAccount()

const iPhone = devices['iPhone 14']

test.use({
  viewport: iPhone.viewport,
  userAgent: iPhone.userAgent,
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: iPhone.deviceScaleFactor,
  locale: 'fr-FR',
})

test.describe('App Store review journey', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium-mobile',
      'Captures App Review : projet mobile uniquement',
    )
  })

  test('login shows Sign in with Apple + Google', async ({ page }) => {
    await page.goto('/auth/login')
    await prepareStablePage(page)
    await expect(page.getByRole('button', { name: 'Continuer avec Apple' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continuer avec Google' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible()
    await expect(page).toHaveScreenshot('app-store-login.png', { fullPage: true })
  })

  test('register shows Sign in with Apple + legal consent', async ({ page }) => {
    await page.goto('/auth/register')
    await prepareStablePage(page)
    await expect(page.getByRole('button', { name: 'Continuer avec Apple' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Créer mon compte' })).toBeVisible()
    await expect(page).toHaveScreenshot('app-store-register.png', { fullPage: true })
  })

  test('privacy policy nutrition labels surface', async ({ page }) => {
    await page.goto('/legal/privacy')
    await prepareStablePage(page)
    await expect(page.getByRole('heading', { name: /Politique de confidentialité/i })).toBeVisible()
    await expect(page.getByText(/Sign in with Apple, App Store In-App Purchase/)).toBeVisible()
    await expect(page).toHaveScreenshot('app-store-privacy.png', { fullPage: true })
  })

  test('terms of use', async ({ page }) => {
    await page.goto('/legal/terms')
    await prepareStablePage(page)
    await expect(page.getByRole('heading', { name: /Conditions/i })).toBeVisible()
    await expect(page).toHaveScreenshot('app-store-terms.png', { fullPage: true })
  })

  test('paid subscription terms (CGV)', async ({ page }) => {
    await page.goto('/legal/cgv')
    await prepareStablePage(page)
    await expect(page.getByText(/In-App Purchase App Store/)).toBeVisible()
    await expect(page).toHaveScreenshot('app-store-cgv.png', { fullPage: true })
  })

  test('authenticated athlete home + premium paywall', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md — skip parcours connecté App Review')

    await loginWithLocalAccount(page, account!)
    await prepareStablePage(page)
    await expect(page).toHaveScreenshot('app-store-home.png', { fullPage: true })

    await page.goto('/app/premium')
    await prepareStablePage(page)
    await expect(page.getByRole('button', { name: /M’abonner|Commencer l’essai/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Restaurer mes achats' })).toBeVisible()
    await expect(page).toHaveScreenshot('app-store-premium.png', { fullPage: true })
  })
})
