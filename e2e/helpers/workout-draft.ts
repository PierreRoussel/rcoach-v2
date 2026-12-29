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
  // L'app recrée parfois sa base juste après la connexion : on réessaie au lieu d'attendre sans fin.
  await page.evaluate(async (value) => {
    const write = () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('rcoach-v2')
        // Base absente à cet instant : ne pas la créer vide à la place de l'app.
        open.onupgradeneeded = () => open.transaction?.abort()
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          try {
            const tx = db.transaction('activeDraft', 'readwrite')
            const store = tx.objectStore('activeDraft')
            if (value) store.put(value)
            else store.delete('current')
            tx.oncomplete = () => {
              db.close()
              resolve()
            }
            tx.onabort = () => {
              db.close()
              reject(tx.error)
            }
          } catch (error) {
            db.close()
            reject(error)
          }
        }
      })
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await write()
      } catch (error) {
        if (attempt === 20) throw error
        await new Promise((resolve) => setTimeout(resolve, 150))
      }
    }
  }, draft)
}
