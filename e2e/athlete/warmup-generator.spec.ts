import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/**
 * Spec workout-warmup-generator — en séance active, sur un exercice chargé :
 * « Générer l'échauffement » insère 40/60/80 % × 5/3/1 avant les séries de travail.
 * Prérequis : compte de test dans .local/test-account.md (absent → skip).
 */
const account = readLocalTestAccount()

type CatalogExercise = { id: string; name: string; muscle_group?: string | null }

async function captureCatalogExercise(page: Page): Promise<CatalogExercise> {
  const found = page.waitForResponse(async (response) => {
    if (!/graphql/.test(response.url()) || response.request().method() !== 'POST') return false
    const body = (await response.json().catch(() => null)) as { data?: { exercises?: CatalogExercise[] } } | null
    return Boolean(body?.data?.exercises?.length)
  }, { timeout: 30_000 })
  await page.goto('/app/exercises')
  const body = (await (await found).json()) as { data: { exercises: CatalogExercise[] } }
  return body.data.exercises[0]!
}

/** Colonne RPE affichée quel que soit le réglage du compte de test : la capture en dépend. */
async function showRpeColumn(page: Page) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    if (/^\s*mutation\b/.test(query) || !query.includes('rpe_enabled')) {
      await route.fallback()
      return
    }
    const response = await route.fetch()
    const body = (await response.text()).replace(/"rpe_enabled"\s*:\s*false/g, '"rpe_enabled":true')
    await route.fulfill({ response, body })
  })
}

function draftWith(exercise: CatalogExercise, trackingMode: string) {
  return {
    id: 'current',
    title: `E2E échauffement ${Date.now()}`,
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    sessionMode: 'circuit',
    defaultRestSeconds: 60,
    activeStepIndex: 0,
    lastCompletedStep: null,
    sourceTemplateId: null,
    exercises: [
      {
        lineKey: 'e2e-warmup-line',
        exerciseId: exercise.id,
        exerciseName: 'Squat',
        exerciseNameFr: 'Squat',
        muscleGroup: exercise.muscle_group ?? 'legs',
        equipment: 'barbell',
        trackingMode,
        defaultRestSeconds: 60,
        sets: [0, 1].map((setIndex) => ({
          setIndex,
          setType: 'normal',
          weightKg: 100,
          reps: 5,
          restSeconds: 60,
          completedAt: null,
        })),
      },
    ],
  }
}

test.describe('générateur d’échauffement en séance active', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip générateur d’échauffement')
  test.use({ viewport: { width: 390, height: 844 } })

  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  })

  test('insère les séries d’échauffement avant les séries de travail', async ({ page }) => {
    await showRpeColumn(page)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const exercise = await captureCatalogExercise(page)

    await writeActiveDraft(page, draftWith(exercise, 'weighted'))
    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    await page.getByTestId('generate-warmup').click()
    await expect(page.getByText('Échauffement ajouté avant vos séries de travail.')).toBeVisible()

    const weights = ['40', '60', '80', '100', '100']
    for (const [setIndex, weight] of weights.entries()) {
      const row = page.locator(`[data-circuit-step-key="0:${setIndex}"]`)
      await expect(row.locator('input[inputmode="decimal"]').first()).toHaveValue(weight)
    }
    await expect(page.getByRole('button', { name: 'Options série 1' })).toHaveText('É')
    await expect(page.getByRole('button', { name: 'Options série 4' })).toHaveText('4')
    await expect(page.getByTestId('generate-warmup')).toBeVisible()
    await expect(page.locator('[data-circuit-step-key="0:0"]')).toHaveScreenshot('warmup-first-set.png')

    await writeActiveDraft(page, null)
  })

  test('pas de bouton pour un exercice chronométré', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const exercise = await captureCatalogExercise(page)

    await writeActiveDraft(page, draftWith(exercise, 'timed'))
    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    await expect(page.locator('[data-circuit-step-key="0:0"]')).toBeVisible()
    await expect(page.getByTestId('generate-warmup')).toHaveCount(0)

    await writeActiveDraft(page, null)
  })
})
