import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'

const account = readLocalTestAccount()

type DexieModule = {
  db: {
    syncQueue: {
      add: (item: Record<string, unknown>) => Promise<number>
      delete: (id: number) => Promise<void>
      get: (id: number) => Promise<unknown>
    }
  }
}

/**
 * Écrit une mutation nutrition dans la file via l'instance Dexie de l'app (liveQuery).
 * `failed: true` : jamais rejouée automatiquement, donc aucun envoi au serveur.
 */
async function addNutritionQueueItem(page: Page, failed: boolean): Promise<number> {
  return page.evaluate(async (isFailed) => {
    const { db } = (await import('/src/lib/db/dexie.ts')) as DexieModule
    return db.syncQueue.add({
      type: 'delete_meal_entry',
      payload: JSON.stringify({ id: '00000000-0000-4000-8000-00000000e2e0' }),
      createdAt: new Date().toISOString(),
      attempts: isFailed ? 1 : 0,
      userId: null,
      failed: isFailed,
      lastError: isFailed ? 'e2e : permission denied' : null,
    })
  }, failed)
}

async function queueItemExists(page: Page, id: number) {
  return page.evaluate(async (key) => {
    const { db } = (await import('/src/lib/db/dexie.ts')) as DexieModule
    return (await db.syncQueue.get(key)) != null
  }, id)
}

async function deleteQueueItem(page: Page, id: number) {
  await page.evaluate(async (key) => {
    const { db } = (await import('/src/lib/db/dexie.ts')) as DexieModule
    await db.syncQueue.delete(key)
  }, id)
}

test.describe('journal alimentaire : pas de perte silencieuse @serveur-dev', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip auth')

  test('une modification refusée reste visible et s’ignore explicitement', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.waitForURL(/\/app\/?$/, { timeout: 45_000 })
    await dismissAccountDialogs(page)
    await page.goto('/app/diet')

    const id = await addNutritionQueueItem(page, true)
    try {
      const banner = page.getByTestId('nutrition-sync-failed')
      await expect(banner).toContainText('refusée par le serveur', { timeout: 5_000 })

      await banner.getByRole('button', { name: 'Ignorer' }).click()
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toContainText('Ignorer ces modifications ?')
      await dialog.getByRole('button', { name: 'Ignorer' }).click()

      await expect(banner).toHaveCount(0, { timeout: 5_000 })
      expect(await queueItemExists(page, id)).toBe(false)
    } finally {
      await deleteQueueItem(page, id)
    }
  })

  test('la déconnexion prévient quand le journal n’est pas envoyé', async ({ page, context }) => {
    await loginWithLocalAccount(page, account!)
    await page.waitForURL(/\/app\/?$/, { timeout: 45_000 })
    await dismissAccountDialogs(page)
    await page.goto('/app/profile')
    await expect(page.getByRole('heading', { level: 1, name: 'Profil' })).toBeVisible({ timeout: 45_000 })

    // Rejeu seulement au retour réseau / premier plan / montage de /app : l'entrée
    // ajoutée ici reste en attente ; hors ligne, ni rejeu ni vraie déconnexion.
    const id = await addNutritionQueueItem(page, false)
    await context.setOffline(true)
    try {
      await page.getByRole('button', { name: 'Se déconnecter' }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: 'Se déconnecter' }).click()

      const warning = page.getByRole('alertdialog').filter({ hasText: 'Journal non synchronisé' })
      await expect(warning).toContainText('Une modification de votre journal alimentaire')
      await warning.getByRole('button', { name: 'Synchroniser d’abord' }).click()

      await expect(page.getByText(/^Hors ligne : reconnectez-vous au réseau/)).toBeVisible()
      await expect(page).toHaveURL(/\/app\/profile\/?$/)
      expect(await queueItemExists(page, id)).toBe(true)
    } finally {
      await context.setOffline(false)
      await deleteQueueItem(page, id)
    }
  })
})
