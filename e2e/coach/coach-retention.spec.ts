import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount, userIdFromAuthorization } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

const ACTIVE_ID = '00000000-0000-4000-8000-0000000000d1'
const IDLE_ID = '00000000-0000-4000-8000-0000000000d2'
const GONE_ID = '00000000-0000-4000-8000-0000000000d3'
const DAY_MS = 86_400_000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()

type Scenario = 'portfolio' | 'empty'

/** Relations et séances simulées : la section lit ListMyCoachClients et GetCoachRetention. */
async function mockRetention(page: Page, scenario: Scenario) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    const coachId = userIdFromAuthorization(await route.request().headerValue('authorization')) ?? 'coach'
    if (body.includes('ListMyCoachClients')) {
      const base = { coach_id: coachId, share_body_metrics: false, share_nutrition: false }
      const relations =
        scenario === 'empty'
          ? [
              {
                ...base,
                id: 'rel-pending',
                athlete_id: null,
                invited_email: 'invite.retention@example.com',
                status: 'pending',
                created_at: daysAgo(3),
                last_invited_at: daysAgo(3),
                athlete: null,
              },
            ]
          : [
              {
                ...base,
                id: 'rel-active',
                athlete_id: ACTIVE_ID,
                invited_email: 'actif.retention@example.com',
                status: 'active',
                created_at: daysAgo(150),
                athlete: { id: ACTIVE_ID, display_name: 'Alice Rétention' },
              },
              {
                ...base,
                id: 'rel-idle',
                athlete_id: IDLE_ID,
                invited_email: 'pause.retention@example.com',
                status: 'active',
                created_at: daysAgo(120),
                athlete: { id: IDLE_ID, display_name: 'Bruno Rétention' },
              },
              {
                ...base,
                id: 'rel-gone',
                athlete_id: GONE_ID,
                invited_email: 'parti.retention@example.com',
                status: 'archived',
                created_at: daysAgo(200),
                archived_at: daysAgo(160),
                athlete: { id: GONE_ID, display_name: 'Chloé Rétention' },
              },
            ]
      await route.fulfill({ json: { data: { coach_clients: relations } } })
      return
    }
    if (body.includes('GetCoachRetention')) {
      await route.fulfill({
        json: {
          data: {
            workouts: [
              { user_id: ACTIVE_ID, started_at: daysAgo(2), program_session_id: null },
              { user_id: ACTIVE_ID, started_at: daysAgo(40), program_session_id: null },
              { user_id: IDLE_ID, started_at: daysAgo(30), program_session_id: null },
            ],
            programs: [],
          },
        },
      })
      return
    }
    await route.fallback()
  })
}

test.describe('statistiques coach : rétention', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('affiche taux, durée, graphique accessible et lien vers « Qui a besoin de vous »', async ({ page }) => {
    await mockRetention(page, 'portfolio')
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/analytics')

    const section = page.getByTestId('coach-retention')
    await expect(section.getByRole('heading', { name: 'Rétention', exact: true })).toBeVisible({ timeout: 30_000 })

    // 3 clients arrivés il y a ≥ 90 jours, la cliente partie au bout de 40 jours : 2 sur 3.
    await expect(section.getByText('Rétention à 90 jours')).toBeVisible()
    await expect(section.getByText('2 sur 3 clients')).toBeVisible()
    await expect(section.getByTestId('retention-milestones')).toContainText('30 jours : 100 % (3/3)')
    await expect(section.getByTestId('retention-milestones')).toContainText('90 jours : 67 % (2/3)')
    await expect(section.getByText('3 clients suivis')).toBeVisible()
    // Bruno n'a plus de séance depuis 30 jours : signalé comme à risque.
    await expect(section.getByText('Dont 1 prioritaire')).toBeVisible()

    // Définitions écrites en clair sous les chiffres.
    await expect(
      section.getByText('Un client est compté actif ce mois-ci s’il a fait au moins une séance.'),
    ).toBeVisible()

    // Tableau « Voir les données » du graphique mensuel.
    const table = section.getByTestId('chart-data-table').first()
    await table.getByText('Voir les données').click()
    await expect(table.getByRole('columnheader', { name: 'Activité non visible' })).toBeVisible()

    await expect(section.getByTestId('coach-help-link')).toHaveAttribute('href', /\/help\/coach\/statistiques/)

    await section.getByTestId('retention-watchlist-link').click()
    await expect(page).toHaveURL(/\/coach#qui-a-besoin-de-vous$/)
  })

  test('explique l’état vide quand aucun client n’a accepté', async ({ page }) => {
    await mockRetention(page, 'empty')
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/analytics')

    await expect(page.getByTestId('retention-empty')).toBeVisible({ timeout: 30_000 })
  })

  test('reste lisible sur mobile, sans débordement horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await mockRetention(page, 'portfolio')
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/analytics')

    const section = page.getByTestId('coach-retention')
    await expect(section.getByText('Rétention à 90 jours')).toBeVisible({ timeout: 30_000 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  })
})
