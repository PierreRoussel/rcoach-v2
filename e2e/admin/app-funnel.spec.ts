import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('admin : arrivée dans l’app', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test('affiche les étapes et leur part des premières ouvertures', async ({ page }) => {
    // Compte de test promu admin côté client, KPI simulés : rien n'est écrit sur le backend.
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      if (!(route.request().postData() ?? '').includes('GetMyProfile')) return route.fallback()
      const response = await route.fetch()
      const json = await response.json()
      const profile = json?.data?.profiles?.[0]
      if (profile) profile.role = 'admin'
      await route.fulfill({ response, json })
    })
    await page.route('**/admin-kpi', async (route) => {
      const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      }
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (route.request().postDataJSON()?.action !== 'app_funnel') {
        return route.fulfill({ status: 500, headers, json: { error: 'non simulé' } })
      }
      await route.fulfill({
        headers,
        json: {
          value: [
            { platform: 'android', step: 'first_open', count: 10 },
            { platform: 'android', step: 'signed_in', count: 4 },
          ],
        },
      })
    })

    await loginWithLocalAccount(page, account!)
    await page.goto('/coach/admin?tab=analytics')
    await dismissAccountDialogs(page)

    const card = page.getByTestId('admin-app-funnel')
    await expect(card.getByRole('row', { name: /Première ouverture/ })).toContainText('10')
    await expect(card.getByRole('row', { name: /^Connecté/ })).toContainText('4 (40 %)')
    // Mobile : les chiffres tiennent dans l'écran, sans défilement horizontal.
    await expect(card.getByRole('cell', { name: '4 (40 %)' })).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: test.info().outputPath('arrivee.png') })
  })
})
