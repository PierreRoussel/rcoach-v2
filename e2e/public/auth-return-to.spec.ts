import { test, expect, type Page, type Route } from '@playwright/test'

import { answerSignInFromCachedSession, readLocalTestAccount, submitLogin } from '../helpers/auth'

const account = readLocalTestAccount()

function footerLoginLink(page: Page) {
  return page.getByRole('contentinfo').getByRole('link', { name: 'Connexion', exact: true })
}

/** Rôle coach forcé côté GetMyProfile : le compte de test réel n'est jamais modifié. */
async function forceCoachRole(page: Page) {
  await page.route(/graphql/, async (route: Route) => {
    const body = route.request().postData() ?? ''
    if (!body.includes('GetMyProfile')) {
      await route.fallback()
      return
    }
    const response = await route.fetch()
    const json = (await response.json()) as {
      data?: { profiles?: Array<Record<string, unknown>> }
    }
    const row = json.data?.profiles?.[0]
    if (row) row.role = 'both'
    await route.fulfill({ response, json })
  })
}

test.describe('post-login return intent', () => {
  test('coach landing login links carry returnTo=/coach?activate=1', async ({ page }) => {
    await page.goto('/pour-les-coachs')
    await expect(page.getByTestId('coach-conversion-landing')).toBeVisible({ timeout: 30_000 })

    const login = footerLoginLink(page)
    await expect(login).toHaveAttribute('href', '/auth/login?returnTo=%2Fcoach%3Factivate%3D1')

    await login.click()
    await expect(page).toHaveURL(/\/auth\/login\?returnTo=%2Fcoach%3Factivate%3D1$/)
    // L'intention survit au passage login ↔ inscription.
    await expect(page.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute(
      'href',
      '/auth/register?returnTo=%2Fcoach%3Factivate%3D1',
    )
  })

  test('generic marketing pages keep the default destination', async ({ page }) => {
    await page.goto('/tarifs')
    await expect(footerLoginLink(page)).toHaveAttribute('href', '/auth/login')
  })

  test('protected app deep link comes back after login', async ({ page }) => {
    await page.goto('/app/diet')
    await expect(page).toHaveURL(/\/auth\/login\?returnTo=%2Fapp%2Fdiet$/, { timeout: 30_000 })
  })

  test('logging in from the coach landing opens the coach ERP', async ({ page }) => {
    test.skip(!account, 'Compte de test local absent (.local/test-account.md)')
    // Vraie connexion par formulaire (le cache de session ne couvre pas returnTo) :
    // sous la limite de connexions Nhost, les reprises de submitLogin dépassent 60 s.
    test.slow()
    await forceCoachRole(page)
    await answerSignInFromCachedSession(page, account!)

    await page.goto('/pour-les-coachs')
    await footerLoginLink(page).click()
    await expect(page).toHaveURL(/\/auth\/login\?returnTo=/)
    // Connexion réelle par formulaire : `submitLogin` ressoumet si l'auth Nhost limite
    // les connexions rapprochées (suite complète en parallèle).
    await submitLogin(page, account!)

    await expect(page).toHaveURL(/\/coach(\/bienvenue)?\/?$/, { timeout: 45_000 })
  })
})
