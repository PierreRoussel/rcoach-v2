import { expect, test, type Page } from '@playwright/test'

import { enableTips, loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

/**
 * Séance active : écran maintenu allumé (Screen Wake Lock) et avertissement des
 * séries non validées à la fin. Aucune séance n'est enregistrée (on continue la séance
 * puis on abandonne le brouillon local).
 */
const account = readLocalTestAccount()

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

function exerciseLine(lineKey: string, name: string, setCount: number) {
  return {
    lineKey,
    exerciseId: `00000000-0000-4000-8000-0000000000${lineKey.slice(-2)}`,
    exerciseName: name,
    exerciseNameFr: name,
    muscleGroup: 'chest',
    equipment: 'barbell',
    trackingMode: 'auto',
    defaultRestSeconds: 60,
    sets: Array.from({ length: setCount }, (_, setIndex) => ({
      setIndex,
      setType: 'normal',
      weightKg: 20,
      reps: 10,
      restSeconds: 60,
      completedAt: null,
    })),
  }
}

test.describe('séance active : écran allumé et fin de séance', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip séance active')
  test.use({ viewport: { width: 390, height: 844 } })

  test('maintient l’écran et signale les séries restantes', async ({ page }) => {
    // Wake Lock simulé : compte les demandes et libérations.
    await page.addInitScript(() => {
      const state = { requests: 0, releases: 0 }
      ;(window as unknown as { __wakeLock: typeof state }).__wakeLock = state
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request: async () => {
            state.requests += 1
            const sentinel = {
              released: false,
              release: async () => {
                sentinel.released = true
                state.releases += 1
              },
              addEventListener: () => {},
            }
            return sentinel
          },
        },
      })
    })

    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)

    await writeActiveDraft(page, {
      id: 'current',
      title: 'E2E écran allumé',
      startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      sessionMode: 'circuit',
      defaultRestSeconds: 60,
      activeStepIndex: 0,
      lastCompletedStep: null,
      sourceTemplateId: null,
      exercises: [
        {
          lineKey: 'e2e-wake-line',
          exerciseId: '00000000-0000-4000-8000-0000000000e2',
          exerciseName: 'Développé couché',
          exerciseNameFr: 'Développé couché',
          muscleGroup: 'chest',
          equipment: 'barbell',
          trackingMode: 'auto',
          defaultRestSeconds: 60,
          sets: [0, 1, 2].map((setIndex) => ({
            setIndex,
            setType: 'normal',
            weightKg: 20,
            reps: 10,
            restSeconds: 60,
            completedAt: null,
          })),
        },
      ],
    })

    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __wakeLock: { requests: number } }).__wakeLock.requests))
      .toBeGreaterThan(0)

    await page.getByRole('button', { name: 'Valider la série', exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Dévalider la série 1' })).toBeVisible()

    await page.getByRole('button', { name: 'Terminer la séance' }).first().click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText('(1 série)')
    await expect(dialog.getByTestId('finish-remaining-sets')).toHaveText(
      'Il reste 2 séries non validées : elles ne seront pas enregistrées.',
    )
    await dialog.getByRole('button', { name: 'Continuer la séance' }).click()
    await expect(dialog).toBeHidden()

    // Quitter l'écran séance (navigation interne) relâche le verrou.
    await page.evaluate(() => {
      window.history.pushState({}, '', '/app/sessions')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(page).toHaveURL(/\/app\/sessions/)
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __wakeLock: { releases: number } }).__wakeLock.releases))
      .toBeGreaterThan(0)

    await writeActiveDraft(page, null)
  })

  test('conseil de réordonnancement : affiché une fois, masqué après « Compris »', async ({
    page,
  }) => {
    await enableTips(page)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    await writeActiveDraft(page, {
      id: 'current',
      title: 'E2E conseil',
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      sessionMode: 'circuit',
      defaultRestSeconds: 60,
      activeStepIndex: 0,
      lastCompletedStep: null,
      sourceTemplateId: null,
      exercises: [
        exerciseLine('e2e-tip-a1', 'Développé couché', 1),
        exerciseLine('e2e-tip-b2', 'Rowing barre', 1),
      ],
    })

    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    const tip = page.getByTestId('tip-workout-reorder')
    await expect(tip).toBeVisible()
    await tip.getByRole('button', { name: 'Compris' }).click()
    await expect(tip).toHaveCount(0)

    await page.reload()
    await prepareStablePage(page)
    await expect(page.getByRole('button', { name: 'Terminer la séance' }).first()).toBeVisible()
    await expect(page.getByTestId('tip-workout-reorder')).toHaveCount(0)

    await writeActiveDraft(page, null)
  })
})
