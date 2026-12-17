import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

/** Réponse bouchonnée de la fonction session-import (aucun appel LLM en e2e). */
const AI_FIXTURE = {
  sessions: [
    {
      title: 'Séance photo',
      program_title: null,
      session_mode: 'circuit',
      emom_interval_seconds: null,
      emom_total_minutes: null,
      global_rest_seconds: 90,
      unparsed_lines: ['Semaine 1'],
      language: 'fr',
      blocks: [
        {
          kind: 'single',
          exercises: [
            {
              raw_name: 'Squat',
              normalized_name_en: 'Squat',
              equipment_hint: 'barbell',
              unilateral: false,
              notes: null,
              rest_seconds: null,
              source_ref: 'Squat 3x5 100',
              confidence: { name: 'high', values: 'high' },
              sets: [1, 2, 3].map(() => ({
                set_type: 'normal',
                reps: 5,
                reps_max: null,
                is_amrap: false,
                weight_kg: 100,
                weight_unit_source: 'kg',
                target_percent_1rm: null,
                duration_seconds: null,
                distance_m: null,
                rest_seconds: null,
                target_rpe: null,
                tempo: null,
              })),
            },
          ],
        },
      ],
    },
  ],
}

async function openImport(page: Page) {
  await prepareStablePage(page)
  await loginWithLocalAccount(page, account!)
  await page.goto('/app/sessions/import')
  await dismissAccountDialogs(page)
  await expect(page.getByRole('heading', { name: 'Importer une séance' })).toBeVisible()
}

test.describe('Import de séance', () => {
  test('texte collé : parseur local, revue, exercice douteux présélectionné puis ignoré', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    await openImport(page)

    await page.getByRole('button', { name: /Texte/ }).click()
    await page
      .getByTestId('import-text-input')
      .fill('Jambes\nSquat 4x8 @80kg RPE 8\nZzkx wombat 3x10')
    await page.getByRole('button', { name: 'Analyser' }).click()

    await expect(page.getByTestId('import-summary')).toContainText('2 exercices, 7 séries')
    await expect(page.getByTestId('import-review-item')).toHaveCount(2)
    // Le plus proche est toujours présélectionné : rien de bloquant, mais à vérifier.
    await expect(page.getByTestId('import-continue')).toBeEnabled()

    const unknown = page.getByTestId('import-review-item').filter({ hasText: 'Zzkx wombat' })
    await expect(unknown.getByText('À vérifier')).toBeVisible()
    await unknown.getByRole('button', { name: 'Changer' }).click()
    await page.getByRole('button', { name: 'Ignorer cette ligne' }).click()

    await expect(page.getByTestId('import-continue')).toBeEnabled()
    await page.getByTestId('import-continue').click()
    await expect(page.locator('input[value="Jambes"]')).toBeVisible()
  })

  test('gabarit CSV RCoach : lu sans IA', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    let aiCalls = 0
    await page.route(/\/v1\/session-import$/, async (route) => {
      // La lecture du quota n'est pas un appel IA.
      if (!route.request().postData()?.includes('"action":"quota"')) aiCalls += 1
      await route.fulfill({ status: 500, body: '{}' })
    })
    await openImport(page)

    await page.getByRole('button', { name: /Fichier Excel/ }).click()
    await page.getByTestId('import-file-input').setInputFiles({
      name: 'seance.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Exercice;Séries;Reps;Charge (kg)\nSquat;3;5;100\n'),
    })

    await expect(page.getByTestId('import-summary')).toContainText('1 exercice, 3 séries')
    expect(aiCalls).toBe(0)
  })

  test('photo : réponse IA bouchonnée, lignes non comprises', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    await page.route(/\/v1\/session-import$/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(AI_FIXTURE) }),
    )
    await openImport(page)

    await page.getByRole('button', { name: /Photo/ }).click()
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )
    await page.locator('input[type="file"][multiple]').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png })
    await page.getByRole('button', { name: 'Analyser' }).click()

    await expect(page.getByTestId('import-summary')).toContainText('1 exercice, 3 séries')
    await expect(page.getByTestId('import-unparsed')).toContainText('Semaine 1')
    await page.getByRole('button', { name: 'Ignorer' }).last().click()
    await expect(page.getByTestId('import-unparsed')).toHaveCount(0)
  })

  test('quota IA gratuit épuisé : message, upsell, photo bloquée, texte en local', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')
    const quota = {
      isPremium: false, period: 'lifetime', limit: 1, used: 1, remaining: 0, since: null, resetsAt: null,
    }
    let aiCalls = 0
    await page.route(/\/v1\/session-import$/, async (route) => {
      if (route.request().postData()?.includes('"action":"quota"')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ quota }) })
        return
      }
      aiCalls += 1
      await route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Quota', quota }) })
    })
    await openImport(page)

    await page.getByRole('button', { name: /Photo/ }).click()
    await expect(page.getByTestId('ai-import-quota')).toContainText('import IA offert est utilisé')
    await expect(page.getByTestId('ai-import-upsell')).toHaveAttribute('href', /\/app\/premium/)
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )
    await page.locator('input[type="file"][multiple]').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png })
    await expect(page.getByRole('button', { name: 'Analyser' })).toBeDisabled()

    await page.goto('/app/sessions/import')
    await page.getByRole('button', { name: /Texte/ }).click()
    await page.getByTestId('import-text-input').fill('Jambes\nSquat 4x8 @80kg\nZzkx wombat 3x10\nblabla')
    await page.getByRole('button', { name: 'Analyser' }).click()
    await expect(page.getByTestId('import-summary')).toBeVisible()
    expect(aiCalls).toBe(0)
  })
})
