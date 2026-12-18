import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/**
 * Spec workout-plate-1rm-calculator — en séance active, sur un exercice à la barre :
 * ouvrir le calculateur, lire les disques par côté et le 1RM, appliquer la charge.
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

function draftWith(exercise: CatalogExercise, equipment: string) {
  return {
    id: 'current',
    title: `E2E calculateur ${Date.now()}`,
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    sessionMode: 'circuit',
    defaultRestSeconds: 60,
    activeStepIndex: 0,
    lastCompletedStep: null,
    sourceTemplateId: null,
    exercises: [
      {
        lineKey: 'e2e-plate-line',
        exerciseId: exercise.id,
        exerciseName: 'Squat',
        exerciseNameFr: 'Squat',
        muscleGroup: exercise.muscle_group ?? 'legs',
        equipment,
        trackingMode: 'weighted',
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

test.describe('calculateur de disques en séance active', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip calculateur de disques')
  test.use({ viewport: { width: 390, height: 844 } })

  test('disques par côté, 1RM et application de la charge', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const exercise = await captureCatalogExercise(page)

    await writeActiveDraft(page, draftWith(exercise, 'barbell'))
    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    await page.getByTestId('plate-calculator-open').click()
    const drawer = page.getByTestId('plate-calculator-drawer')
    await expect(drawer).toBeVisible()
    await expect(drawer.getByTestId('plate-calculator-target')).toHaveValue('100')
    await expect(drawer.getByTestId('plate-calculator-plates')).toHaveText('1×25 · 1×15')
    await expect(drawer.getByTestId('plate-calculator-1rm')).toContainText('116,7 kg')

    await drawer.getByTestId('plate-calculator-target').fill('102,5')
    await expect(drawer.getByTestId('plate-calculator-plates')).toHaveText('1×25 · 1×15 · 1×1,25')
    await expect(drawer).toHaveScreenshot('plate-calculator-drawer.png')

    await drawer.getByRole('button', { name: 'Appliquer' }).click()
    await expect(drawer).toBeHidden()
    const firstRow = page.locator('[data-circuit-step-key="0:0"]')
    await expect(firstRow.locator('input[inputmode="decimal"]').first()).toHaveValue(/102[,.]5/)

    await writeActiveDraft(page, null)
  })

  test('pas de calculateur sur un exercice aux haltères', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const exercise = await captureCatalogExercise(page)

    await writeActiveDraft(page, draftWith(exercise, 'dumbbell'))
    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    await expect(page.locator('[data-circuit-step-key="0:0"]')).toBeVisible()
    await expect(page.getByTestId('plate-calculator-open')).toHaveCount(0)

    await writeActiveDraft(page, null)
  })
})
