import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

/**
 * Audit RS-P2-03 — séance active réelle, sans mock réseau :
 * démarrer, valider 2 séries, recharger, couper le réseau, terminer
 * (enregistrement différé), rétablir le réseau, vérifier l'historique.
 * Prérequis : compte de test dans .local/test-account.md (absent → skip).
 * Crée une séance réelle « E2E séance active … » sur le compte de test.
 */
const account = readLocalTestAccount()

type CatalogExercise = { id: string; name: string; muscle_group?: string | null; equipment?: string | null }

/** Récupère un exercice réel du catalogue à partir des réponses GraphQL de la page Exercices. */
async function captureCatalogExercise(page: Page): Promise<CatalogExercise> {
  const found = page.waitForResponse(async (response) => {
    if (!/graphql/.test(response.url()) || response.request().method() !== 'POST') return false
    const body = (await response.json().catch(() => null)) as { data?: { exercises?: CatalogExercise[] } } | null
    return Boolean(body?.data?.exercises?.length)
  })
  await page.goto('/app/exercises')
  const response = await found
  const body = (await response.json()) as { data: { exercises: CatalogExercise[] } }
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

test.describe('séance active réelle (RS-P2-03)', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip séance active réelle')
  test.use({ viewport: { width: 390, height: 844 } })

  test('valider, recharger, terminer hors ligne puis synchroniser', async ({ page, context }) => {
    test.setTimeout(120_000)
    const title = `E2E séance active ${Date.now()}`

    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const exercise = await captureCatalogExercise(page)

    // Démarrer : brouillon minimal (le démarrage depuis un modèle est couvert ailleurs).
    await writeActiveDraft(page, {
      id: 'current',
      title,
      startedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
      sessionMode: 'circuit',
      defaultRestSeconds: 60,
      activeStepIndex: 0,
      lastCompletedStep: null,
      sourceTemplateId: null,
      exercises: [
        {
          lineKey: 'e2e-active-line',
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          exerciseNameFr: exercise.name,
          muscleGroup: exercise.muscle_group ?? 'other',
          equipment: exercise.equipment ?? 'other',
          trackingMode: 'auto',
          defaultRestSeconds: 60,
          sets: [0, 1].map((setIndex) => ({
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

    // Valider 2 séries.
    for (let i = 0; i < 2; i += 1) {
      await page.getByRole('button', { name: 'Valider la série' }).first().click()
    }
    await expect(page.getByRole('button', { name: 'Dévalider la série 2' })).toBeVisible()

    // Recharger : le brouillon Dexie restaure les séries validées.
    await page.reload()
    await prepareStablePage(page)
    await dismissAccountDialogs(page)
    await expect(page.getByRole('button', { name: 'Dévalider la série 1' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Dévalider la série 2' })).toBeVisible()

    // Couper le réseau puis terminer : enregistrement mis en file.
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Terminer la séance' }).first().click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText('2 séries')
    await dialog.getByRole('button', { name: 'Terminer' }).click()

    // Rétablir : la file de synchronisation rejoue, la séance arrive dans l'historique.
    await context.setOffline(false)
    await page.goto('/app/sessions?tab=history')
    await prepareStablePage(page)
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 45_000 })
  })
})
