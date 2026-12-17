import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const publicExercise = {
  id: 'base-1',
  name: 'Seated squat',
  name_fr: 'Squat assis',
  muscle_group: 'legs',
  secondary_muscle_groups: ['glutes'],
  equipment: 'barbell',
  equipment_options: ['barbell'],
  is_public: true,
  tracking_mode: 'auto',
  created_by: null,
  forked_from_id: null,
  fork_status: null,
}

test.describe('catalogue exercices : modifier un exercice public', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test('crée une copie perso liée à l’original', async ({ page }) => {
    let insertedFork: Record<string, unknown> | null = null
    await page.route(/\/v1(\/graphql)?$/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('ListAllExercises')) {
        await route.fulfill({ json: { data: { exercises: [publicExercise] } } })
        return
      }
      if (body.includes('InsertExerciseFork')) {
        insertedFork = JSON.parse(body).variables.object
        await route.fulfill({
          json: {
            data: {
              insert_exercises_one: {
                ...publicExercise,
                ...insertedFork,
                id: 'fork-1',
                fork_status: 'pending',
              },
            },
          },
        })
        return
      }
      await route.continue()
    })

    await loginWithLocalAccount(page, account!)
    await page.goto('/app/exercises')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    await page.getByRole('button', { name: /Modifier/ }).first().click()
    await page.getByLabel('Nom (FR)').fill('Squat')
    await expect(page.getByText("1 différence(s) avec l'exercice du catalogue.")).toBeVisible()
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect.poll(() => insertedFork).toMatchObject({
      name_fr: 'Squat',
      forked_from_id: 'base-1',
      is_public: false,
    })
  })
})
