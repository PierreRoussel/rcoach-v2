import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'

const account = readLocalTestAccount()

const TITLE = 'Séance e2e file réactive'

type DexieModule = {
  db: {
    syncQueue: {
      add: (item: Record<string, unknown>) => Promise<number>
      delete: (id: number) => Promise<void>
    }
  }
}

/**
 * Écrit dans la file via l'instance Dexie de l'application (module servi par
 * Vite) : la réactivité `liveQuery` ne voit que les écritures passant par Dexie.
 */
async function addFailedWorkoutToQueue(page: Page): Promise<number> {
  return page.evaluate(async (title) => {
    const { db } = (await import('/src/lib/db/dexie.ts')) as DexieModule
    // `failed: true` : jamais rejouée automatiquement (aucun envoi au serveur).
    return db.syncQueue.add({
      type: 'insert_workout',
      payload: JSON.stringify({ title }),
      createdAt: new Date().toISOString(),
      attempts: 5,
      userId: null,
      failed: true,
      lastError: 'e2e',
    })
  }, TITLE)
}

async function deleteQueueItem(page: Page, id: number) {
  await page.evaluate(async (key) => {
    const { db } = (await import('/src/lib/db/dexie.ts')) as DexieModule
    await db.syncQueue.delete(key)
  }, id)
}

test.describe('bandeau de synchronisation en attente @serveur-dev', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip auth')

  test('réagit aux écritures de la file sans attendre une interrogation', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    const banner = page.getByTestId('pending-workout-sync')
    await expect(banner).toHaveCount(0)

    const id = await addFailedWorkoutToQueue(page)
    try {
      // Ancien comportement : interrogation toutes les 5 s. Réactif : quasi immédiat.
      await expect(banner).toContainText(TITLE, { timeout: 2_500 })
    } finally {
      await deleteQueueItem(page, id)
    }
    await expect(banner).toHaveCount(0, { timeout: 2_500 })
  })
})
