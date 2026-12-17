import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

// PNG 1×1 : l'image est redimensionnée côté client puis envoyée au stockage (mocké).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

/** Ouvre le sélecteur d'exercices depuis un modèle de séance du compte de test (sans le modifier). */
async function openPickerFromTemplate(page: Page) {
  await loginWithLocalAccount(page, account!)
  await page.goto('/app/sessions')
  await dismissAccountDialogs(page)
  await prepareStablePage(page)
  await page.getByRole('link', { name: 'Modifier', exact: true }).first().click()
  await page.waitForURL(/\/app\/sessions\/[0-9a-f-]+/)
  await page.getByRole('button', { name: 'Ajouter un exercice' }).first().click()
  await page.waitForURL(/\/app\/workout\/add-exercise/)
}

test.describe('séance : créer un exercice avec description et illustration', () => {
  test.skip(!account, 'Pas de compte e2e')

  test('crée l’exercice depuis le sélecteur et l’ajoute à la séance', async ({ page }) => {
    let inserted: Record<string, unknown> | null = null
    let uploadedBucket: string | null = null

    await page.route(/\/v1\/files\/?$/, async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      uploadedBucket = (route.request().postDataBuffer()?.toString('latin1') ?? '').includes(
        'exercise-illustrations',
      )
        ? 'exercise-illustrations'
        : 'autre'
      await route.fulfill({
        status: 201,
        json: { processedFiles: [{ id: '11111111-1111-4111-8111-111111111111', name: 'x.jpg' }] },
      })
    })
    await page.route(/\/v1\/files\/11111111-/, (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    )
    await page.route(/\/v1(\/graphql)?$/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('InsertExercise(')) {
        inserted = JSON.parse(body).variables.object
        await route.fulfill({
          json: {
            data: {
              insert_exercises_one: {
                ...inserted,
                id: '22222222-2222-4222-8222-222222222222',
                name_fr: null,
                secondary_muscle_groups: [],
                equipment_options: [inserted!.equipment],
              },
            },
          },
        })
        return
      }
      await route.continue()
    })
    await page.route(/functions\..*\/enrich-exercise-content/, (route) => route.fulfill({ json: { ok: true } }))

    await openPickerFromTemplate(page)
    await page.getByRole('button', { name: 'Créer un exercice' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouvel exercice' })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Nom').fill('Fente bulgare tempo E2E')
    await dialog.getByLabel('Description').fill('Pied arrière sur le banc, descente en 3 secondes.')
    await dialog.locator('input[type="file"]').setInputFiles({
      name: 'fente.png',
      mimeType: 'image/png',
      buffer: PNG,
    })
    await expect(dialog.getByRole('img', { name: "Illustration de l'exercice" })).toBeVisible()
    await dialog.getByRole('button', { name: 'Créer et ajouter' }).click()

    await expect.poll(() => inserted).toMatchObject({
      name: 'Fente bulgare tempo E2E',
      description_fr: 'Pied arrière sur le banc, descente en 3 secondes.',
      demo_poster_file_id: '11111111-1111-4111-8111-111111111111',
      content_status: 'partial',
      is_public: false,
    })
    expect(uploadedBucket).toBe('exercise-illustrations')
    // Retour à l'éditeur de séance avec l'exercice ajouté.
    await page.waitForURL(/\/app\/sessions\/[0-9a-f-]+/)
    await expect(page.getByText('Fente bulgare tempo E2E').first()).toBeVisible()
  })

  test('modifie la description d’un exercice depuis sa fiche', async ({ page }) => {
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
      description_fr: 'Description générique.',
      demo_poster_file_id: null,
      created_by: null,
      forked_from_id: null,
      fork_status: null,
    }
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
          json: { data: { insert_exercises_one: { ...publicExercise, ...insertedFork, id: 'fork-1', fork_status: 'pending' } } },
        })
        return
      }
      await route.continue()
    })

    await openPickerFromTemplate(page)
    await page.getByRole('button', { name: /^Squat assis/ }).click()
    await page.getByRole('button', { name: 'Barre', exact: true }).click()
    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: "Modifier l'exercice" })
    await expect(dialog.getByLabel('Description')).toHaveValue('Description générique.')
    await dialog.getByLabel('Description').fill('Squat assis sur box, dos neutre.')
    await expect(dialog.getByText("1 différence(s) avec l'exercice du catalogue.")).toBeVisible()
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()
    await expect.poll(() => insertedFork).toMatchObject({
      description_fr: 'Squat assis sur box, dos neutre.',
      forked_from_id: 'base-1',
    })
  })
})
