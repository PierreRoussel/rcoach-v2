import path from 'node:path'

import { test, expect, type Page, type Route } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()
const FIXTURE = path.join(process.cwd(), 'e2e/fixtures/hevy-export.csv')

/** Mutations de fond de l'application (hors import), bloquées elles aussi mais attendues. */
const BACKGROUND_MUTATIONS = new Set(['ReconcileMySubscription'])

type ExistingWorkouts = (range: { start: string; end: string }) => Array<{ started_at: string; title: string }>

/**
 * Les écritures (séances, alias) sont bouchonnées : le compte de test n'est pas
 * pollué et on vérifie exactement ce qui serait envoyé. Toute autre mutation est
 * refusée ; celles qui ne sont pas des mutations de fond connues sont relevées
 * dans `blockedMutations` (doit rester vide). Les séances
 * existantes sur la plage du fichier sont simulées (`existing`).
 */
async function stubWrites(page: Page, existing: ExistingWorkouts = () => []) {
  const inserted: Array<{ title: string; exercises: number; startedAt: string }> = []
  const blockedMutations: string[] = []
  const ranges: Array<{ start: string; end: string }> = []
  await page.route(/\/v1(\/graphql)?$/, async (route: Route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('ListMyWorkoutsInRange')) {
      const { start, end } = JSON.parse(body).variables as { start: string; end: string }
      ranges.push({ start, end })
      const workouts = existing({ start, end }).map((workout, index) => ({
        id: `existing-${index}`,
        ended_at: null,
        workout_template_id: null,
        program_session_id: null,
        ...workout,
      }))
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { workouts } }) })
      return
    }
    if (body.includes('InsertWorkout')) {
      const object = JSON.parse(body).variables.object
      inserted.push({
        title: object.title,
        exercises: object.workout_exercises.data.length,
        startedAt: object.started_at,
      })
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
    const query = (() => {
      try {
        return String(JSON.parse(body).query ?? '')
      } catch {
        return ''
      }
    })()
    const mutation = /^\s*mutation\s*(\w*)/.exec(query)
    if (mutation) {
      const name = mutation[1] || '(anonyme)'
      if (!BACKGROUND_MUTATIONS.has(name)) blockedMutations.push(name)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ errors: [{ message: 'Mutation bloquée par le test e2e' }] }),
      })
      return
    }
    await route.fallback()
  })
  return { inserted, blockedMutations, ranges }
}

async function openImportWithFixture(page: Page) {
  await prepareStablePage(page)
  await loginWithLocalAccount(page, account!)
  await page.goto('/app/import')
  await dismissAccountDialogs(page)
  const fileInput = page.getByTestId('history-import-file')
  await expect(fileInput).toBeEnabled({ timeout: 20_000 })
  await fileInput.setInputFiles(FIXTURE)
  await expect(page.getByTestId('history-import-summary')).toContainText('2 séances, 6 exercices (Hevy)')
}

/** Rend l'import possible : l'inconnu est ignoré, les « à vérifier » validés. */
async function resolveReview(page: Page) {
  const rows = page.getByTestId('history-review-item')
  await rows.filter({ hasText: 'Zzkx Wombat Press' }).getByRole('button', { name: 'Rechercher ou créer' }).click()
  await page.getByRole('button', { name: 'Ignorer cet exercice' }).click()
  const confirmButtons = page.getByTestId('history-confirm')
  for (let count = await confirmButtons.count(); count > 0; count -= 1) {
    await confirmButtons.first().click()
  }
}

test.describe('Import d’historique Hevy', () => {
  test('revue : reconnus, dictionnaire, inconnu à ignorer explicitement, rapport', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    const { inserted, blockedMutations } = await stubWrites(page)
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
    expect(inserted.map(({ title, exercises }) => ({ title, exercises }))).toEqual([
      { title: 'Leg Day', exercises: 2 },
      { title: 'Push Day', exercises: 3 },
    ])
    await expect(page.getByTestId('history-import-duplicates')).toHaveCount(0)
    expect(blockedMutations).toEqual([])
  })

  test('doublons : une séance déjà présente (même minute) est ignorée, sauf choix contraire', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    // La plage demandée commence à la minute de « Push Day » (séance la plus ancienne) :
    // on la simule déjà enregistrée, avec des secondes et un autre nom.
    const { inserted, blockedMutations, ranges } = await stubWrites(page, ({ start }) => [
      { started_at: new Date(Date.parse(start) + 42_000).toISOString().replace('Z', '+00:00'), title: 'Renommée' },
    ])
    await openImportWithFixture(page)

    const duplicates = page.getByTestId('history-import-duplicates')
    await expect(duplicates).toContainText('1 séance déjà présente sera ignorée.')
    expect(ranges.length).toBeGreaterThan(0)
    await resolveReview(page)
    await expect(page.getByTestId('history-import-submit')).toHaveText('Importer 1 séance')

    // Choix contraire puis retour : le libellé suit.
    await page.getByTestId('history-include-duplicates').click()
    await expect(duplicates).toContainText('1 séance déjà présente sera importée à nouveau.')
    await expect(page.getByTestId('history-import-submit')).toHaveText('Importer 2 séances')
    await page.getByTestId('history-include-duplicates').click()

    await page.getByTestId('history-import-submit').click()
    const report = page.getByTestId('history-import-report')
    await expect(report).toContainText('Terminé : 1 séance importée')
    await expect(report).toContainText('1 séance déjà présente ignorée.')
    expect(inserted.map((workout) => workout.title)).toEqual(['Leg Day'])
    expect(blockedMutations).toEqual([])
  })

  test('doublons : « Les importer quand même » réimporte tout', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    const { inserted, blockedMutations } = await stubWrites(page, ({ start, end }) => [
      { started_at: start, title: 'Push Day' },
      // Minute de « Leg Day » (fin de plage = dernière minute + 59,999 s).
      { started_at: new Date(Date.parse(end) - 59_999).toISOString(), title: 'Leg Day' },
    ])
    await openImportWithFixture(page)

    await expect(page.getByTestId('history-import-duplicates')).toContainText('2 séances déjà présentes seront ignorées.')
    await resolveReview(page)
    await expect(page.getByTestId('history-import-submit')).toBeDisabled()
    await page.getByTestId('history-include-duplicates').click()
    await expect(page.getByTestId('history-import-submit')).toBeEnabled()
    await page.getByTestId('history-import-submit').click()

    const report = page.getByTestId('history-import-report')
    await expect(report).toContainText('Terminé : 2 séances importées')
    await expect(report).not.toContainText('déjà présente')
    expect(inserted.map((workout) => workout.title)).toEqual(['Leg Day', 'Push Day'])
    expect(blockedMutations).toEqual([])
  })

  test('fichier qui n’est pas un export Hevy ou Strong : message clair', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    const { blockedMutations } = await stubWrites(page)
    await prepareStablePage(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/import')
    await dismissAccountDialogs(page)

    const fileInput = page.getByTestId('history-import-file')
    await expect(fileInput).toBeEnabled({ timeout: 20_000 })
    await fileInput.setInputFiles({ name: 'autre.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') })
    await expect(page.getByText('Fichier non reconnu : un export CSV Hevy ou Strong est attendu.')).toBeVisible()
    expect(blockedMutations).toEqual([])
  })
})
