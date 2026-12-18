import { test, expect, type Page, type Route } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

type ProfileRow = Record<string, unknown> & { role: string }

/**
 * Force le rôle renvoyé par GetMyProfile, et intercepte UpdateMyProfile sans toucher
 * le compte réel : l'e2e ne dépend pas du rôle du compte de test et ne le modifie jamais.
 */
async function forceProfileRole(page: Page, initialRole: string) {
  const state = { role: initialRole, lastProfile: null as ProfileRow | null, updates: 0 }

  await page.route(/graphql/, async (route: Route) => {
    const body = route.request().postData() ?? ''

    // Profil coach vierge : l'onboarding démarre à « bienvenue » quel que soit
    // l'état réel du compte de test (sinon il reprend à l'étape déjà remplie).
    if (body.includes('MyCoachProfile')) {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ data: { coach_profiles_by_pk: null } }),
      })
      return
    }

    if (body.includes('UpdateMyProfile')) {
      const changes = (JSON.parse(body) as { variables?: { changes?: { role?: string } } })
        .variables?.changes
      if (changes?.role) {
        state.role = changes.role
        state.updates += 1
        await route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            data: { update_profiles_by_pk: { ...state.lastProfile, role: state.role } },
          }),
        })
        return
      }
    }

    if (body.includes('GetMyProfile')) {
      const response = await route.fetch()
      const json = (await response.json()) as { data?: { profiles?: ProfileRow[] } }
      const rows = json.data?.profiles
      if (rows?.[0]) {
        rows[0].role = state.role
        state.lastProfile = rows[0]
      }
      await route.fulfill({ response, json })
      return
    }

    await route.fallback()
  })

  return state
}

test.describe('coach access — anonymous visitor', () => {
  test('/coach redirects to the website landing, not to login', async ({ page }) => {
    await page.goto('/coach/clients')

    await expect(page).toHaveURL(/\/pour-les-coachs$/, { timeout: 30_000 })
    const landing = page.getByTestId('coach-conversion-landing')
    await expect(landing).toBeVisible()
    // Rendue dans le site vitrine (MarketingShell), pas dans l'app.
    await expect(page.getByRole('banner').getByRole('link', { name: 'RCoach' }).first()).toHaveAttribute('href', '/')
    await expect(page.getByRole('heading', { name: 'Connexion' })).toHaveCount(0)

    await landing.getByRole('link', { name: 'Activer mon espace coach' }).first().click()
    await expect(page).toHaveURL(/\/auth\/register/)
    expect(page.url()).toContain('returnTo=%2Fcoach')
  })

  test('website landing (visual)', async ({ page }) => {
    await page.goto('/pour-les-coachs')
    await expect(page.getByTestId('coach-conversion-landing')).toBeVisible({ timeout: 30_000 })
    await prepareStablePage(page)
    await expect(page).toHaveScreenshot('coach-conversion-landing-anonymous.png')
  })
})

test.describe('coach access — non-coach landing', () => {
  test.skip(!account, 'Pas de compte de test dans .local/test-account.md')

  test('athlete is sent from /coach to the website landing, then activates', async ({
    page,
  }) => {
    const state = await forceProfileRole(page, 'athlete')

    await loginWithLocalAccount(page, account!)
    await page.goto('/coach/clients')

    await expect(page).toHaveURL(/\/pour-les-coachs$/, { timeout: 30_000 })
    const landing = page.getByTestId('coach-conversion-landing')
    await expect(landing).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 1, name: /Vous, vous coachez/ }),
    ).toBeVisible()

    // L'ERP ne doit jamais être monté pour un non-coach.
    await expect(page.getByRole('link', { name: 'Programmes' })).toHaveCount(0)

    // Tarifs, comparatif, fonctionnalités.
    await expect(page.getByTestId('coach-plan-starter')).toBeVisible()
    await expect(page.getByTestId('coach-plan-pro')).toContainText('24 €')
    await page.getByRole('radio', { name: 'Mensuel' }).click()
    await expect(page.getByTestId('coach-plan-pro')).toContainText('29 €')
    await expect(page.getByRole('heading', { name: /Pourquoi les coachs passent à RCoach/ })).toBeVisible()

    await page.evaluate(() => window.scrollTo(0, 0))
    await prepareStablePage(page)

    // Activation → onboarding coach ; le rôle `both` n'est posé qu'à la fin
    // (parcours complet : e2e/coach/coach-onboarding.spec.ts).
    await page.getByTestId('coach-plan-starter').getByRole('button').click()
    await page.waitForURL(/\/coach\/bienvenue$/, { timeout: 30_000 })
    await expect(page.getByTestId('coach-onboarding-step-bienvenue')).toBeVisible({
      timeout: 30_000,
    })
    expect(state.updates).toBe(0)
    expect(state.role).toBe('athlete')
  })
})
