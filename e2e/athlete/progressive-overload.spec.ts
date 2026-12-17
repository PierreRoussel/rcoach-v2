import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

/**
 * Spec workout-progressive-overload — en séance active, l'indice de surcharge
 * propose +2,5 kg au plafond de reps et « Appliquer » met à jour les séries de travail
 * (échauffement intact). Historique simulé : la dernière performance est mockée.
 * Prérequis : compte de test dans .local/test-account.md (absent → skip).
 */
const account = readLocalTestAccount()

type CatalogExercise = { id: string; name: string; muscle_group?: string | null }

async function captureCatalogExercise(page: Page): Promise<CatalogExercise> {
  const found = page.waitForResponse(async (response) => {
    if (!/graphql/.test(response.url()) || response.request().method() !== 'POST') return false
    const body = (await response.json().catch(() => null)) as { data?: { exercises?: CatalogExercise[] } } | null
    return Boolean(body?.data?.exercises?.length)
  })
  await page.goto('/app/exercises')
  const body = (await (await found).json()) as { data: { exercises: CatalogExercise[] } }
  return body.data.exercises[0]!
}

async function writeActiveDraft(page: Page, draft: unknown | null) {
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('rcoach-v2')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const tx = db.transaction('activeDraft', 'readwrite')
        const store = tx.objectStore('activeDraft')
        if (value) store.put(value)
        else store.delete('current')
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
    })
  }, draft)
}

const LAST_PERFORMANCE_ROW = {
  workout: { title: 'Push E2E', started_at: '2026-12-10T08:00:00.000Z' },
  equipment: 'barbell',
  tracking_mode: 'weighted',
  exercise: {
    name: 'Bench Press',
    name_fr: 'Développé couché',
    equipment: 'barbell',
    muscle_group: 'chest',
    secondary_muscle_groups: [],
    tracking_mode: 'weighted',
  },
  sets: [
    { set_index: 0, set_type: 'warmup', weight_kg: 40, reps: 10, duration_seconds: null, distance_km: null, rpe: null },
    { set_index: 1, set_type: 'normal', weight_kg: 60, reps: 8, duration_seconds: null, distance_km: null, rpe: 7 },
  ],
}

async function mockLastPerformance(page: Page) {
  await page.route(/graphql\.[a-z0-9-]+\.nhost\.run\/v1/, async (route) => {
    const body = route.request().postDataJSON() as { query?: string } | null
    if (body?.query?.includes('GetLastExercisePerformance')) {
      await route.fulfill({ json: { data: { workout_exercises: [LAST_PERFORMANCE_ROW] } } })
      return
    }
    await route.fallback()
  })
}

function draftWith(exercise: CatalogExercise) {
  return {
    id: 'current',
    title: `E2E surcharge ${Date.now()}`,
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    sessionMode: 'circuit',
    defaultRestSeconds: 60,
    activeStepIndex: 0,
    lastCompletedStep: null,
    sourceTemplateId: null,
    exercises: [
      {
        lineKey: 'e2e-overload-line',
        exerciseId: exercise.id,
        exerciseName: 'Bench Press',
        exerciseNameFr: 'Développé couché',
        muscleGroup: 'chest',
        equipment: 'barbell',
        trackingMode: 'weighted',
        defaultRestSeconds: 60,
        sets: [
          { setIndex: 0, setType: 'warmup', weightKg: 40, reps: 10, restSeconds: 60, completedAt: null },
          { setIndex: 1, setType: 'normal', weightKg: 60, reps: 8, restSeconds: 60, completedAt: null },
          { setIndex: 2, setType: 'normal', weightKg: 60, reps: 8, restSeconds: 60, completedAt: null },
        ],
      },
    ],
  }
}

test.describe('indice de surcharge progressive en séance active', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip surcharge progressive')
  test.use({ viewport: { width: 390, height: 844 } })

  test('appliquer la suggestion met à jour les séries de travail seulement', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const exercise = await captureCatalogExercise(page)

    await mockLastPerformance(page)
    await writeActiveDraft(page, draftWith(exercise))
    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    await expect(page.getByText(/Plafond atteint — \+2\.?5 kg à 7 reps/)).toBeVisible()
    await page.getByRole('button', { name: 'Appliquer', exact: true }).click()

    const expected = [
      ['40', '10'],
      ['62.5', '7'],
      ['62.5', '7'],
    ]
    for (const [setIndex, [weight, reps]] of expected.entries()) {
      const row = page.locator(`[data-circuit-step-key="0:${setIndex}"]`)
      await expect(row.locator('input[inputmode="decimal"]').first()).toHaveValue(
        new RegExp(`^${weight!.replace('.', '[.,]')}$`),
      )
      await expect(row.getByRole('button', { name: 'Choisir le nombre de répétitions' })).toHaveText(reps!)
    }

    await writeActiveDraft(page, null)
  })
})
