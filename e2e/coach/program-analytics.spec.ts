import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { mockCoachPortfolio } from '../helpers/coach-portfolio'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach : analytics d’un programme', () => {
  test('route protégée : redirige vers la landing coach', async ({ page }) => {
    await page.goto('/coach/programs/00000000-0000-0000-0000-000000000000/analytics')
    await expect(page).toHaveURL(/\/pour-les-coachs/)
  })

  test('le bouton Statistiques du builder ouvre la page statistiques (et pas le builder)', async ({
    page,
  }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    await mockCoachPortfolio(page)
    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs')
    await dismissAccountDialogs(page)

    const programLink = page.locator('a[href^="/coach/programs/"]:not([href$="/new"])').first()
    await programLink.click()

    // Lien du builder (la navigation latérale a aussi « Statistiques » → /coach/analytics).
    await page.locator('a[href$="/analytics"][href^="/coach/programs/"]').click()
    await expect(page).toHaveURL(/\/coach\/programs\/[^/]+\/analytics$/)
    await expect(page.getByText('Statistiques du programme')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Groupes musculaires / semaine' })).toBeVisible()
  })

  test('programme sans séance : explication et lien vers le calendrier au lieu de graphiques vides', async ({
    page,
  }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    const programId = '00000000-0000-4000-8000-0000000000c1'
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      if (!route.request().postData()?.includes('GetProgram(')) {
        await route.fallback()
        return
      }
      await route.fulfill({
        json: {
          data: {
            programs_by_pk: {
              id: programId,
              name: 'Programme vide E2E',
              description: null,
              is_template: false,
              athlete_id: null,
              duration_weeks: 4,
              start_date: '2026-12-14',
              status: 'draft',
              created_at: '2026-12-14T08:00:00.000Z',
              athlete: null,
              program_sessions: [],
              program_days: [],
            },
          },
        },
      })
    })
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto(`/coach/programs/${programId}/analytics`)

    const empty = page.getByTestId('program-analytics-empty')
    await expect(empty).toBeVisible({ timeout: 30_000 })
    await expect(empty).toContainText('Ajoutez des séances au calendrier')
    await expect(page.getByRole('heading', { name: 'Groupes musculaires / semaine' })).toHaveCount(0)
    await empty.getByRole('link', { name: 'Ouvrir le programme' }).click()
    await expect(page).toHaveURL(new RegExp(`/coach/programs/${programId}$`))
  })
})
