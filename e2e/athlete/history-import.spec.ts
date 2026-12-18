import path from 'node:path'

import { test, expect, type Page, type Route } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()
const FIXTURE = path.join(process.cwd(), 'e2e/fixtures/hevy-export.csv')

/**
 * Les écritures (séances, alias) sont bouchonnées : le compte de test n'est pas
 * pollué et on vérifie exactement ce qui serait envoyé.
 */
async function stubWrites(page: Page) {
  const inserted: Array<{ title: string; exercises: number }> = []
  await page.route(/\/v1(\/graphql)?$/, async (route: Route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('InsertWorkout')) {
      const object = JSON.parse(body).variables.object
      inserted.push({ title: object.title, exercises: object.workout_exercises.data.length })
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: { insert_workouts_one: { id: `e2e-${inserted.length}`, title: object.title, started_at: object.started_at, workout_exercises: [] } },
        }),
      })
      return
    }
    if (body.includes('UpsertExerciseImportAliases')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { insert_exercise_import_aliases: { affected_rows: 1 } } }),
      })
      return
    }
    await route.fallback()
  })
  return inserted
}

test.describe('Import d’historique Hevy', () => {
  test('revue : reconnus, dictionnaire, inconnu à ignorer explicitement, rapport', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    const inserted = await stubWrites(page)
    await prepareStablePage(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/import')
    await dismissAccountDialogs(page)
    await expect(page.getByRole('heading', { name: 'Importer un historique' })).toBeVisible()

    const fileInput = page.getByTestId('history-import-file')
    await expect(fileInput).toBeEnabled({ timeout: 20_000 })
    await fileInput.setInputFiles(FIXTURE)

    const summary = page.getByTestId('history-import-summary')
    await expect(summary).toContainText('2 séances, 6 exercices (Hevy)')

    const rows = page.getByTestId('history-review-item')
    await expect(rows).toHaveCount(6)
    // Ce qui reste à traiter vient en premier.
    const unknown = rows.first()
    await expect(unknown).toContainText('Zzkx Wombat Press')
    await expect(unknown).toHaveAttribute('data-status', 'unknown')
    await expect(page.getByTestId('history-import-submit')).toBeDisabled()

    // Nom anglais traduit par le dictionnaire ; « Leg Curl » n'est pas « Leg Press ».
    await expect(rows.filter({ hasText: 'Chest Dip' })).toHaveAttribute('data-status', 'ok')
    const legCurl = rows.filter({ hasText: 'Lying Leg Curl (Machine)' })
    await expect(legCurl).not.toHaveAttribute('data-status', 'unknown')
    await expect(legCurl).not.toContainText('Presse à cuisses')

    // L'inconnu n'est jamais ignoré en silence : choix explicite.
    await unknown.getByRole('button', { name: 'Rechercher ou créer' }).click()
    await expect(page.getByRole('button', { name: /Créer « Zzkx Wombat Press »/ })).toBeVisible()
    await page.getByRole('button', { name: 'Ignorer cet exercice' }).click()
    await expect(rows.filter({ hasText: 'Zzkx Wombat Press' })).toHaveAttribute('data-status', 'ignored')

    // Les « à vérifier » éventuels sont validés un par un.
    const confirmButtons = page.getByTestId('history-confirm')
    for (let count = await confirmButtons.count(); count > 0; count -= 1) {
      await confirmButtons.first().click()
    }

    await expect(page.getByTestId('history-import-submit')).toBeEnabled()
    await page.getByTestId('history-import-submit').click()

    const report = page.getByTestId('history-import-report')
    await expect(report).toContainText('Terminé : 2 séances importées')
    await expect(report).toContainText('Exercices ignorés : Zzkx Wombat Press')
    expect(inserted).toEqual([
      { title: 'Leg Day', exercises: 2 },
      { title: 'Push Day', exercises: 3 },
    ])
  })

  test('fichier qui n’est pas un export Hevy ou Strong : message clair', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    await prepareStablePage(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/import')
    await dismissAccountDialogs(page)

    const fileInput = page.getByTestId('history-import-file')
    await expect(fileInput).toBeEnabled({ timeout: 20_000 })
    await fileInput.setInputFiles({ name: 'autre.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') })
    await expect(page.getByText('Fichier non reconnu : un export CSV Hevy ou Strong est attendu.')).toBeVisible()
  })
})
