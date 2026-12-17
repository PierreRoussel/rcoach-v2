import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach : import de séance dans un jour de programme', () => {
  test('route protégée : redirige vers la landing coach', async ({ page }) => {
    await page.goto('/coach/programs/00000000-0000-0000-0000-000000000000/import?day=2026-03-02')
    await expect(page).toHaveURL(/\/pour-les-coachs/)
  })

  test('texte collé → revue → éditeur → séance posée sur le jour, retour au builder', async ({
    page,
  }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    // Aucun appel IA en e2e : le texte est entièrement compris par le parseur local.
    let aiCalls = 0
    await page.route(/\/v1\/session-import$/, async (route) => {
      aiCalls += 1
      await route.fulfill({ status: 500, body: '{}' })
    })

    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs')
    await dismissAccountDialogs(page)

    const programLink = page.locator('a[href^="/coach/programs/"]:not([href$="/new"])').first()
    test.skip((await programLink.count()) === 0, 'Aucun programme client sur le compte coach')
    await programLink.click()

    const importButton = page.getByRole('button', { name: 'Importer une séance' })
    test.skip(
      !(await importButton.isVisible({ timeout: 15_000 }).catch(() => false)),
      'Programme sans builder calendrier (template) ou jour hors durée',
    )
    await importButton.click()

    await expect(page).toHaveURL(/\/coach\/programs\/[^/]+\/import\?day=\d{4}-\d{2}-\d{2}/)
    await expect(page.getByRole('heading', { name: 'Importer une séance' })).toBeVisible()
    await expect(page.getByText(/· ajout au /)).toBeVisible()

    await page.getByRole('button', { name: /Texte/ }).click()
    const name = `E2E import coach ${Date.now()}`
    await page.getByTestId('import-text-input').fill(`${name}\nSquat 3x5 @100kg`)
    await page.getByRole('button', { name: 'Analyser' }).click()
    await expect(page.getByTestId('import-summary')).toContainText('1 exercice, 3 séries')
    await page.getByTestId('import-continue').click()
    await page.getByRole('button', { name: 'Sauvegarder' }).click()

    await expect(page).toHaveURL(/\/coach\/programs\/[^/]+\?day=\d{4}-\d{2}-\d{2}$/, {
      timeout: 30_000,
    })
    await expect(page.getByRole('region', { name: 'Séances du jour' })).toContainText(name)
    expect(aiCalls).toBe(0)
  })

  test('échec de l’insertion puis nouvel essai : un seul modèle créé', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    await page.route(/\/v1\/session-import$/, (route) => route.fulfill({ status: 500, body: '{}' }))

    let insertTemplateCalls = 0
    let failedOnce = false
    await page.route(/graphql/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('insert_workout_templates_one')) insertTemplateCalls += 1
      if (!failedOnce && body.includes('insert_program_sessions_one')) {
        failedOnce = true
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ errors: [{ message: 'échec simulé' }] }),
        })
        return
      }
      await route.continue()
    })

    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs')
    await dismissAccountDialogs(page)

    const programLink = page.locator('a[href^="/coach/programs/"]:not([href$="/new"])').first()
    test.skip((await programLink.count()) === 0, 'Aucun programme client sur le compte coach')
    await programLink.click()
    const importButton = page.getByRole('button', { name: 'Importer une séance' })
    test.skip(
      !(await importButton.isVisible({ timeout: 15_000 }).catch(() => false)),
      'Programme sans builder calendrier (template) ou jour hors durée',
    )
    await importButton.click()

    await page.getByRole('button', { name: /Texte/ }).click()
    const name = `E2E import retry ${Date.now()}`
    await page.getByTestId('import-text-input').fill(`${name}\nSquat 3x5 @100kg`)
    await page.getByRole('button', { name: 'Analyser' }).click()
    await page.getByTestId('import-continue').click()

    await page.getByRole('button', { name: 'Sauvegarder' }).click()
    await expect(page.getByText(/elle ne sera pas recréée/)).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: 'Sauvegarder' }).click()

    await expect(page).toHaveURL(/\/coach\/programs\/[^/]+\?day=\d{4}-\d{2}-\d{2}$/, {
      timeout: 30_000,
    })
    await expect(page.getByRole('region', { name: 'Séances du jour' })).toContainText(name)
    expect(insertTemplateCalls).toBe(1)
  })

  test('programme template : la séance importée devient un nouveau jour', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    await page.route(/\/v1\/session-import$/, (route) => route.fulfill({ status: 500, body: '{}' }))

    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs')
    await dismissAccountDialogs(page)

    const templateLink = page
      .locator('a[href^="/coach/programs/"]:not([href$="/new"])')
      .filter({ hasText: /jour\(s\)/ })
      .first()
    test.skip((await templateLink.count()) === 0, 'Aucun programme template sur le compte coach')
    await templateLink.click()

    await page.getByRole('link', { name: 'Importer une séance' }).click()
    await expect(page).toHaveURL(/\/coach\/programs\/[^/?]+\/import$/)
    await expect(page.getByText(/· nouveau jour/)).toBeVisible()

    await page.getByRole('button', { name: /Texte/ }).click()
    const name = `E2E jour importé ${Date.now()}`
    await page.getByTestId('import-text-input').fill(`${name}\nSquat 3x5 @100kg\nFentes 3x10`)
    await page.getByRole('button', { name: 'Analyser' }).click()
    await page.getByTestId('import-continue').click()
    await page.getByRole('button', { name: 'Sauvegarder' }).click()

    await expect(page).toHaveURL(/\/coach\/programs\/[^/?]+$/, { timeout: 30_000 })
    await page.getByRole('button', { name: new RegExp(name) }).click()
    await expect(page.getByText('3 x 5')).toBeVisible()
  })
})
