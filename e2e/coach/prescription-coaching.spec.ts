import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { freezeClock, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('coach prescription coaching', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip e2e auth')

  test('séance active — chip COACH et RPE fantôme (fixture locale)', async ({
    page,
  }) => {
    // Chrono de séance : figé à 0:00 (startedAt = maintenant figé).
    await freezeClock(page, new Date())
    await loginWithLocalAccount(page, account!)
    await prepareStablePage(page)

    await page.goto('/app/sessions')
    await page.evaluate(async () => {
      const draft = {
        id: 'current',
        title: 'E2E Coach RX',
        startedAt: new Date().toISOString(),
        coachPrescriptionId: 'e2e-rx',
        exercises: [
          {
            exerciseId: '00000000-0000-4000-8000-000000000001',
            exerciseName: 'Squat',
            exerciseNameFr: 'Squat',
            muscleGroup: 'legs',
            equipment: 'barbell',
            trackingMode: 'weight_reps',
            defaultRestSeconds: 90,
            coachOverlay: {
              coachComment: 'Descente contrôlée sur 2 s',
              illustrationFileId: null,
            },
            sets: [
              {
                setIndex: 0,
                setType: 'normal',
                weightKg: 80,
                reps: 5,
                restSeconds: 90,
                completedAt: null,
                targetRpe: 8,
              },
            ],
          },
        ],
        activeStepIndex: 0,
        lastCompletedStep: null,
      }

      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('rcoach-v2')
        request.onerror = () => reject(request.error ?? new Error('IDB open failed'))
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('activeDraft', 'readwrite')
          tx.objectStore('activeDraft').put(draft)
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error ?? new Error('IDB write failed'))
        }
      })
    })

    await page.goto('/app/workout/active')
    await prepareStablePage(page)

    const coachChip = page.getByRole('button', { name: 'Consignes du coach' })
    await expect(coachChip).toBeVisible()
    // La séance défile vers l'exercice en cours après le chargement : position figée en
    // haut de page avant d'ouvrir le tiroir, sinon la capture varie d'un run à l'autre.
    await page.waitForTimeout(500)
    await page.evaluate(() => window.scrollTo(0, 0))
    await coachChip.click()
    await expect(page.getByText('Descente contrôlée sur 2 s')).toBeVisible()
    // Tiroir vaul animé en JS (non coupé par animations: disabled) : attendre la fin du glissement.
    await page.waitForTimeout(600)
    // Capture de l'écran visible : en pleine page, le voile du tiroir (fixed) suit le
    // défilement et laisse le haut de page non assombri.
    await expect(page).toHaveScreenshot('coach-prescription-active-chip.png')
  })
})