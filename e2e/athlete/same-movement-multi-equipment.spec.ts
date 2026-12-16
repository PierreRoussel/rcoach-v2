import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const SQUAT_ID = '00000000-0000-4000-8000-00000000e2e1'

function line(lineKey: string, equipment: string) {
  return {
    lineKey,
    exerciseId: SQUAT_ID,
    exerciseName: 'Squat',
    exerciseNameFr: 'Squat',
    muscleGroup: 'legs',
    equipment,
    trackingMode: 'weighted',
    defaultRestSeconds: 90,
    sets: [0, 1].map((setIndex) => ({
      setIndex,
      setType: 'normal',
      weightKg: equipment === 'barbell' ? 80 : 24,
      reps: 8,
      restSeconds: 90,
      completedAt: null,
    })),
  }
}

/** Brouillon de séance injecté dans Dexie : Squat barre + Squat haltères. */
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

test.describe('même mouvement, plusieurs équipements', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip multi-équipement')
  test.use({ viewport: { width: 390, height: 844 } })

  test.afterEach(async ({ page }) => {
    await writeActiveDraft(page, null).catch(() => undefined)
  })

  test('deux lignes distinctes, libellé suffixé par l’équipement', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    await writeActiveDraft(page, {
      id: 'current',
      title: 'E2E multi-équipement',
      startedAt: new Date().toISOString(),
      sessionMode: 'circuit',
      defaultRestSeconds: 90,
      activeStepIndex: 0,
      lastCompletedStep: null,
      sourceTemplateId: null,
      exercises: [line('e2e-line-barbell', 'barbell'), line('e2e-line-dumbbell', 'dumbbell')],
    })

    await page.goto('/app')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)
    await expect(page.getByText('Squat · Barre').first()).toBeVisible()

    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)
    const lines = page.locator('[data-workout-exercise-id]')
    await expect(lines).toHaveCount(2)
    await expect(page.locator('[data-workout-exercise-id="e2e-line-barbell"]')).toBeVisible()
    await expect(page.locator('[data-workout-exercise-id="e2e-line-dumbbell"]')).toHaveCount(1)
  })
})
