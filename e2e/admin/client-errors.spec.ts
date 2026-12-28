import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('admin : erreurs de l’app', () => {
  test.skip(!account, 'Pas de .local/test-account.md')
  test.use({ viewport: { width: 390, height: 844 } })

  test('affiche une erreur regroupée et sa pile', async ({ page }) => {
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
      if (route.request().postDataJSON()?.action !== 'client_errors') {
        return route.fulfill({ status: 500, headers, json: { error: 'non simulé' } })
      }
      await route.fulfill({
        headers,
        json: {
          value: [
            {
              fingerprint: 'a'.repeat(32),
              platform: 'android',
              source: 'window',
              message: 'TypeError: Cannot read properties of undefined (reading <sets>)',
              stack: 'loadSets index-AbC123.js:12:345',
              route: '/app/workout/active',
              app_version: '1.3.1',
              count: 4,
              first_seen_at: '2026-12-27T08:00:00+00:00',
              last_seen_at: '2026-12-28T09:00:00+00:00',
            },
          ],
        },
      })
    })

    await loginWithLocalAccount(page, account!)
    await page.goto('/coach/admin?tab=analytics')
    await dismissAccountDialogs(page)

    const card = page.getByTestId('admin-client-errors')
    await expect(card).toContainText('Android 1.3.1 · /app/workout/active · 4 fois')
    await card.getByText('Pile d’appels').click()
    await expect(card.getByText('loadSets index-AbC123.js:12:345')).toBeVisible()
    await card.scrollIntoViewIfNeeded()
    await page.screenshot({ path: test.info().outputPath('erreurs.png') })
  })
})
