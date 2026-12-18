import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount, userIdFromAuthorization } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

const ATHLETE_ID = '00000000-0000-4000-8000-0000000000c2'
const DAY_MS = 86_400_000
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()

function workout(id: string, startedAt: string, weightKg: number) {
  return {
    id,
    title: 'Séance E2E',
    started_at: startedAt,
    ended_at: null,
    program_session_id: null,
    coach_prescription_id: null,
    coach_prescription: null,
    heart_rate: { avg_bpm: 128, max_bpm: 165 },
    workout_exercises: [
      {
        exercise: { name: 'Squat', muscle_group: 'quadriceps', secondary_muscle_groups: [] },
        sets: [{ weight_kg: weightKg, reps: 5, set_type: 'normal', rpe: 8 }],
      },
    ],
  }
}

/**
 * Fiche client simulée : relation active SANS partage santé, et des repas/pesées
 * renvoyés quand même par le serveur simulé — le bilan ne doit pas les exposer.
 */
async function mockClientRecord(page: Page) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    const coachId = userIdFromAuthorization(await route.request().headerValue('authorization')) ?? 'coach'
    if (body.includes('ListMyCoachClients')) {
      await route.fulfill({
        json: {
          data: {
            coach_clients: [
              {
                id: 'rel-weekly',
                coach_id: coachId,
                athlete_id: ATHLETE_ID,
                invited_email: 'lea.bilan@example.com',
                contact_email: 'lea.bilan@example.com',
                first_name: 'Léa',
                last_name: 'Bilan',
                status: 'active',
                created_at: ago(90 * DAY_MS),
                share_body_metrics: false,
                share_nutrition: false,
                sharing_requested_at: null,
                athlete: { id: ATHLETE_ID, display_name: 'Léa Bilan' },
              },
            ],
          },
        },
      })
      return
    }
    if (body.includes('GetCoachClientInsights')) {
      await route.fulfill({
        json: {
          data: {
            profiles_by_pk: { id: ATHLETE_ID, display_name: 'Léa Bilan' },
            // Cette semaine (il y a 5 min) et la même journée la semaine précédente.
            workouts: [workout('w-now', ago(5 * 60_000), 110), workout('w-prev', ago(7 * DAY_MS), 100)],
            meal_log_entries: [{ logged_date: new Date().toISOString().slice(0, 10), calories: 2345, protein_g: 150 }],
            user_measurements_by_pk: null,
            nutrition_settings_by_pk: { daily_calorie_target: 2200, protein_pct: 30 },
            weight_entries: [{ weight_kg: 77.7, logged_at: ago(60_000) }],
            programs: [],
          },
        },
      })
      return
    }
    await route.fallback()
  })
}

test.describe('fiche client coach : bilan de la semaine', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('affiche le bilan, respecte l’opt-in et copie un texte prêt à envoyer', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await mockClientRecord(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto(`/coach/clients/${ATHLETE_ID}`)

    const tile = page.getByTestId('client-tile-weekly-review')
    await expect(tile.getByRole('heading', { name: 'Bilan de la semaine' })).toBeVisible({ timeout: 30_000 })
    await expect(tile.getByTestId('weekly-review-range')).toContainText('Cette semaine')
    const stats = tile.getByTestId('weekly-review-stats')
    await expect(stats).toContainText('1 séance réalisée')
    await expect(stats).toContainText('1 / 7 jours actifs')
    await expect(stats).toContainText('550 kg')
    await expect(stats).toContainText('+10 % vs semaine précédente')
    await expect(stats).toContainText('128 bpm')
    await expect(tile.getByTestId('weekly-review-records')).toContainText('Squat')
    // Opt-in absent : ni calories ni poids, même si le serveur en renvoyait.
    await expect(tile.getByTestId('weekly-review-nutrition')).toHaveText('Non partagé par l’athlète')
    await expect(tile.getByTestId('weekly-review-weight')).toHaveText('Non partagé par l’athlète')
    await expect(tile).not.toContainText('2345')
    await expect(tile).not.toContainText('77,7')

    await expect(tile.getByRole('link', { name: 'Envoyer par email le bilan à Léa Bilan' })).toHaveAttribute(
      'href',
      /^mailto:lea\.bilan@example\.com\?subject=/,
    )
    await expect(tile.getByTestId('coach-help-link')).toHaveAttribute('href', /\/help\/coach\/fiche-client$/)

    await tile.getByTestId('weekly-review-copy').click()
    await expect(page.getByText('Bilan copié : collez-le dans un message ou un email.')).toBeVisible()
    const clipboard = await page.evaluate(() => navigator.clipboard.readText())
    expect(clipboard).toMatch(/^Bilan de la semaine du .+ — Léa Bilan/)
    expect(clipboard).toContain('Nutrition : Non partagé par l’athlète')
    expect(clipboard).not.toContain('2345')

    // Navigation : semaine précédente puis retour.
    await tile.getByRole('button', { name: 'Semaine précédente' }).click()
    await expect(tile.getByTestId('weekly-review-range')).toContainText('Semaine dernière')
    await expect(stats).toContainText('500 kg')
    await expect(tile.getByRole('button', { name: 'Semaine suivante' })).toBeEnabled()
    await tile.getByRole('button', { name: 'Cette semaine' }).click()
    await expect(tile.getByRole('button', { name: 'Semaine suivante' })).toBeDisabled()
  })

  test('reste lisible sur mobile', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await mockClientRecord(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto(`/coach/clients/${ATHLETE_ID}`)

    const tile = page.getByTestId('client-tile-weekly-review')
    await expect(tile.getByTestId('weekly-review-stats')).toBeVisible({ timeout: 30_000 })
    const overflow = await tile.evaluate((element) => element.scrollWidth - element.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
    // Grille des tuiles sur une seule colonne : aucune tuile écrasée ni chevauchée
    // (une tuile « span 2 » ne doit pas créer de 2ᵉ colonne implicite).
    const widths = await tile.evaluate((element) => {
      const grid = element.parentElement!
      const gridWidth = grid.getBoundingClientRect().width
      return [...grid.children].map((child) => child.getBoundingClientRect().width / gridWidth)
    })
    expect(widths.length).toBeGreaterThan(3)
    for (const ratio of widths) expect(ratio).toBeGreaterThan(0.97)
  })
})
