import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { mockCoachPortfolio } from '../helpers/coach-portfolio'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

const ATHLETE_ID = '00000000-0000-4000-8000-0000000000a1'
const WORKOUT_ID = '00000000-0000-4000-8000-0000000000b1'

/** Statistiques coach : les séances récentes s'ouvrent en lecture, dates lisibles. */
test.describe('séances récentes des clients', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('une ligne ouvre la séance du client', async ({ page }) => {
    // Sans client actif, la page affiche le premier lancement au lieu de l'activité.
    await mockCoachPortfolio(page)
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      if (!route.request().postData()?.includes('ListClientWorkouts')) {
        await route.fallback()
        return
      }
      await route.fulfill({
        json: {
          data: {
            workouts: [
              {
                id: WORKOUT_ID,
                title: 'Haut du corps E2E',
                started_at: '2026-12-17T17:42:07.000Z',
                ended_at: '2026-12-17T18:40:00.000Z',
                user: { id: ATHLETE_ID, display_name: 'Athlète E2E' },
                workout_exercises: [
                  {
                    exercise: { name: 'Développé couché', muscle_group: 'chest' },
                    sets: [
                      { set_type: 'normal', weight_kg: 100, reps: 12 },
                      { set_type: 'warmup', weight_kg: 40, reps: 10 },
                    ],
                  },
                ],
              },
            ],
          },
        },
      })
    })

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/analytics')

    const card = page.getByTestId('coach-recent-sessions')
    const link = card.getByTestId('coach-recent-session-link').filter({ hasText: 'Haut du corps E2E' })
    await expect(link).toBeVisible({ timeout: 30_000 })
    await expect(link).toContainText('Athlète E2E')
    await expect(link).toContainText('1 exercice')
    // Volume formaté en français (100 × 12, échauffement exclu).
    await expect(page.getByText('1 200', { exact: true }).first()).toBeVisible()
    // Plus d'horodatage brut avec secondes.
    await expect(link).not.toContainText(/\d{2}:\d{2}:\d{2}/)
    await expect(card).not.toContainText('exo(s)')

    await link.click()
    await expect(page).toHaveURL(new RegExp(`/coach/clients/${ATHLETE_ID}/workouts/${WORKOUT_ID}$`))
  })
})
