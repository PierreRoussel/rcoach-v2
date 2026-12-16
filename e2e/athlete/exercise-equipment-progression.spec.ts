import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const SQUAT_ID = '00000000-0000-4000-8000-00000000e2e2'
const DAY_MS = 24 * 60 * 60 * 1000

/** 3 séances barre + 2 haltères, sur les 3 derniers mois. */
function fixtureWorkouts() {
  const plan: Array<[string, number]> = [
    ['barbell', 80],
    ['dumbbell', 24],
    ['barbell', 82.5],
    ['dumbbell', 26],
    ['barbell', 85],
  ]
  return plan.map(([equipment, weight], index) => {
    const startedAt = new Date(Date.now() - (index + 1) * 7 * DAY_MS)
    return {
      id: `e2e-workout-${index}`,
      title: `Jambes ${index + 1}`,
      started_at: startedAt.toISOString(),
      ended_at: new Date(startedAt.getTime() + 3_600_000).toISOString(),
      share_token: null,
      workout_template_id: null,
      workout_exercises: [
        {
          id: `e2e-line-${index}`,
          equipment,
          tracking_mode: 'weighted',
          exercise: {
            id: SQUAT_ID,
            name: 'Squat',
            name_fr: 'Squat',
            muscle_group: 'legs',
            equipment: 'barbell',
          },
          sets: [0, 1, 2].map((setIndex) => ({
            set_index: setIndex,
            weight_kg: weight,
            reps: 8,
            set_type: 'normal',
            rpe: null,
          })),
        },
      ],
    }
  })
}

/** Historique figé côté GraphQL : aucune séance écrite sur le compte de test. */
async function mockStatsGraphql(page: Page) {
  await page.route(/graphql/, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('ListMyWorkoutsStats')) {
      const offset = (JSON.parse(body) as { variables?: { offset?: number } }).variables?.offset ?? 0
      await route.fulfill({ json: { data: { workouts: offset === 0 ? fixtureWorkouts() : [] } } })
      return
    }
    await route.fallback()
  })
}

test.describe('progression par équipement', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip progression équipement')
  test.use({ viewport: { width: 390, height: 844 } })

  test('chips Barre / Haltères, filtre dans l’URL', async ({ page }) => {
    await mockStatsGraphql(page)
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/stats/exercises/${SQUAT_ID}?period=3m`)
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    const chips = page.getByTestId('exercise-stats-equipment-chips')
    await expect(chips).toBeVisible()
    await expect(chips.getByRole('button', { name: 'Barre' })).toBeVisible()
    await expect(chips.getByRole('button', { name: 'Haltères' })).toBeVisible()
    await expect(page.getByText('5 séances')).toBeVisible()

    await chips.getByRole('button', { name: 'Haltères' }).click()
    await expect(page).toHaveURL(/equipment=dumbbell/)
  })

  test('une seule utilisation : pas de chips', async ({ page }) => {
    await page.route(/graphql/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('ListMyWorkoutsStats')) {
        const offset = (JSON.parse(body) as { variables?: { offset?: number } }).variables?.offset ?? 0
        const workouts =
          offset === 0
            ? fixtureWorkouts().filter(
                (workout) => workout.workout_exercises[0]!.equipment === 'barbell',
              )
            : []
        await route.fulfill({ json: { data: { workouts } } })
        return
      }
      await route.fallback()
    })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/stats/exercises/${SQUAT_ID}?period=3m`)
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    await expect(page.getByText('3 séances')).toBeVisible()
    await expect(page.getByTestId('exercise-stats-equipment-chips')).toHaveCount(0)
  })
})
