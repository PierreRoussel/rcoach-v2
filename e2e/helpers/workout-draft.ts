import type { Page } from '@playwright/test'

/**
 * Écrit (ou supprime avec `null`) le brouillon de séance active dans IndexedDB
 * (`rcoach-v2` / `activeDraft`, clé `current`). La page doit déjà être sur l'origine
 * de l'app. Rien n'est envoyé au serveur : la séance n'est enregistrée qu'à la fin.
 */
export async function writeActiveDraft(page: Page, draft: unknown | null): Promise<void> {
  // Ouvrir la base avant l'app la créerait vide : l'écriture échouait alors sans jamais répondre.
  await page.waitForFunction(async () =>
    (await indexedDB.databases()).some((base) => base.name === 'rcoach-v2' && (base.version ?? 0) > 1),
  )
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
