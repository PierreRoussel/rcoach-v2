import { expect, test, type Page } from '@playwright/test'

import { enableTips, loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

const COACH_ROW = {
  display_name_pro: 'Coach E2E',
  business_name: null,
  specialties: [],
  specialty_other: null,
  coach_type: null,
  delivery_modes: [],
  monthly_clients_range: null,
  current_tools: [],
  acquisition_channel: null,
  acquisition_other: null,
  onboarding_completed_at: '2026-12-01T10:00:00.000Z',
  onboarding_skipped_steps: [],
}

/**
 * Coach sans client ni programme (réponses simulées, compte jamais modifié) :
 * profil pro terminé → seule l'étape « profil » est faite.
 */
async function mockFreshCoach(page: Page, programs: unknown[] = []) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    if (query.includes('query MyCoachProfile')) {
      await route.fulfill({ json: { data: { coach_profiles_by_pk: COACH_ROW } } })
      return
    }
    if (query.includes('query ListMyCoachClients')) {
      await route.fulfill({ json: { data: { coach_clients: [] } } })
      return
    }
    if (query.includes('query ListMyPrograms')) {
      await route.fulfill({ json: { data: { programs } } })
      return
    }
    await route.fallback()
  })
}

test.describe('dashboard coach : « Pour bien démarrer »', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('étapes cochées d’après les données, liens réels, masquage durable', async ({ page }) => {
    await enableTips(page)
    await mockFreshCoach(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')

    const card = page.getByTestId('coach-dashboard-next-steps')
    await expect(card).toBeVisible({ timeout: 30_000 })
    const steps = card.getByTestId('coach-next-steps').locator('li')
    await expect(steps).toHaveCount(3)

    await expect(steps.nth(0)).toContainText('Inviter un premier client')
    await expect(steps.nth(0)).toHaveAttribute('aria-current', 'step')
    await expect(steps.nth(0).getByRole('link').first()).toHaveAttribute('href', '/coach/clients')

    await expect(steps.nth(1)).toContainText('Assigner un programme à un client')
    await expect(steps.nth(1).getByRole('link').first()).toHaveAttribute('href', '/coach/programs/new')

    await expect(steps.nth(2)).toContainText('Personnaliser votre profil pro')
    await expect(steps.nth(2)).toHaveAttribute('data-done', 'true')
    await expect(steps.nth(2)).toContainText('(fait)')
    await expect(card).toContainText('Plus que 2 étapes sur 3.')

    // Aucune étape ne renvoie vers le dashboard lui-même.
    await expect(card.locator('a[href="/coach"]')).toHaveCount(0)
    // Aide contextuelle : guide de démarrage + article par étape restante.
    await expect(card.getByRole('link', { name: /Aide : démarrer/ })).toBeVisible()
    await expect(card.getByRole('link', { name: /Aide : inviter un premier client/ })).toBeVisible()

    await card.getByRole('button', { name: 'Masquer « Pour bien démarrer »' }).click()
    await expect(card).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Tableau de bord', exact: true })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByTestId('coach-dashboard-next-steps')).toHaveCount(0)
  })

  test('disparaît dès le premier programme assigné', async ({ page }) => {
    await enableTips(page)
    await mockFreshCoach(page, [
      {
        id: '00000000-0000-4000-8000-000000000001',
        name: 'Programme E2E',
        description: null,
        is_template: false,
        coach_id: null,
        athlete_id: '00000000-0000-4000-8000-000000000002',
        duration_weeks: 4,
        start_date: '2026-12-01',
        status: 'active',
        created_at: '2026-12-01T10:00:00.000Z',
        athlete: { id: '00000000-0000-4000-8000-000000000002', display_name: 'Client E2E' },
        program_sessions: [],
        program_days: [],
      },
    ])
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')

    await expect(page.getByRole('heading', { name: 'Mes clients' })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('coach-dashboard-next-steps')).toHaveCount(0)
  })
})
