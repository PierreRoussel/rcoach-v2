import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount, userIdFromAuthorization } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

const ATHLETE_ID = '00000000-0000-4000-8000-0000000000c1'
const DAY_MS = 86_400_000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()

type Scenario = 'needs-attention' | 'on-track'

/** Relations et séances simulées : le bloc ne lit que les requêtes existantes du tableau de bord. */
async function mockDashboard(page: Page, scenario: Scenario) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    const coachId = userIdFromAuthorization(await route.request().headerValue('authorization')) ?? 'coach'
    if (body.includes('ListMyCoachClients')) {
      const relations = [
        {
          id: 'rel-active',
          coach_id: coachId,
          athlete_id: ATHLETE_ID,
          invited_email: 'lea.e2e@example.com',
          status: 'active',
          created_at: daysAgo(60),
          contact_email: 'lea.e2e@example.com',
          share_body_metrics: false,
          share_nutrition: false,
          athlete: { id: ATHLETE_ID, display_name: 'Léa Watchlist' },
        },
        ...(scenario === 'needs-attention'
          ? [
              {
                id: 'rel-pending',
                coach_id: coachId,
                athlete_id: null,
                invited_email: 'invite.e2e@example.com',
                status: 'pending',
                created_at: daysAgo(10),
                last_invited_at: daysAgo(10),
                athlete: null,
              },
            ]
          : []),
      ]
      await route.fulfill({ json: { data: { coach_clients: relations } } })
      return
    }
    if (body.includes('GetCoachPortfolio')) {
      const lastWorkoutDays = scenario === 'needs-attention' ? 20 : 1
      await route.fulfill({
        json: {
          data: {
            workouts: [
              {
                id: 'w-e2e',
                user_id: ATHLETE_ID,
                title: 'Séance E2E',
                started_at: daysAgo(lastWorkoutDays),
                ended_at: null,
                program_session_id: null,
                workout_exercises: [],
              },
            ],
            meal_log_entries: [],
            programs: [],
          },
        },
      })
      return
    }
    await route.fallback()
  })
}

test.describe('tableau de bord coach : qui a besoin de vous', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('liste le client inactif et l’invitation sans réponse, avec actions directes', async ({ page }) => {
    await mockDashboard(page, 'needs-attention')
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')

    const block = page.getByTestId('coach-watchlist')
    await expect(block.getByRole('heading', { name: 'Qui a besoin de vous' })).toBeVisible({ timeout: 30_000 })
    const rows = block.getByTestId('coach-watchlist-row')
    await expect(rows).toHaveCount(2)

    const client = rows.first()
    await expect(client).toContainText('Léa Watchlist')
    await expect(client).toContainText(/Aucune séance depuis (19|20|21) jours/)
    await expect(client.getByRole('link', { name: 'Écrire à Léa Watchlist' })).toHaveAttribute(
      'href',
      /^mailto:lea\.e2e@example\.com\?subject=/,
    )

    await expect(rows.nth(1)).toContainText('invite.e2e@example.com')
    await expect(rows.nth(1)).toContainText(/Invitation sans réponse depuis (9|10|11) jours/)
    await expect(rows.nth(1).getByRole('link', { name: /Relancer l’invitation/ })).toHaveAttribute('href', '/coach/clients')

    await expect(block.getByTestId('coach-help-link')).toHaveAttribute('href', /\/help\/coach\/tableau-de-bord$/)

    await client.getByRole('link', { name: 'Ouvrir la fiche de Léa Watchlist' }).click()
    await expect(page).toHaveURL(new RegExp(`/coach/clients/${ATHLETE_ID}$`))
  })

  test('affiche l’état vide quand tout le monde est sur les rails', async ({ page }) => {
    await mockDashboard(page, 'on-track')
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')

    await expect(page.getByTestId('coach-watchlist-empty')).toContainText('Tout le monde est sur les rails', {
      timeout: 30_000,
    })
  })

  test('reste lisible sur mobile', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await mockDashboard(page, 'needs-attention')
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')

    const block = page.getByTestId('coach-watchlist')
    await expect(block.getByTestId('coach-watchlist-row').first()).toBeVisible({ timeout: 30_000 })
    const overflow = await block.evaluate((element) => element.scrollWidth - element.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  })
})
