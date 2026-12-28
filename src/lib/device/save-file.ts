import { Capacitor, registerPlugin } from '@capacitor/core'

/** Pont natif local (`android/.../CacheFilePlugin.java`) : écrit un fichier dans le cache de l'app. */
type CacheFilePlugin = {
  write(options: { filename: string; data: string }): Promise<{ uri: string }>
}

let cacheFilePlugin: CacheFilePlugin | null = null

function getCacheFilePlugin() {
  cacheFilePlugin ??= registerPlugin<CacheFilePlugin>('RcoachCacheFile')
  return cacheFilePlugin
}

/**
 * Téléchargement navigateur d'un fichier généré côté client.
 * L'URL est révoquée après coup : une révocation immédiate annule le
 * téléchargement sur certains navigateurs (Firefox, Safari).
 */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Encode en base64 par blocs (évite le dépassement de pile de `String.fromCharCode(...grosTableau)`). */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000
  let binary = ''
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary)
}

/** Retire le dernier export du cache de l'app Android : chaque écriture remplace la précédente. */
export async function clearSavedFiles() {
  if (!Capacitor.isNativePlatform()) return
  await getCacheFilePlugin().write({ filename: 'vide.txt', data: '' }).catch(() => undefined)
}

export type SaveFileOutcome = 'downloaded' | 'shared'

/**
 * Enregistre un fichier pour l'utilisateur.
 * - Web : téléchargement direct.
 * - App Android : la WebView ne sait pas télécharger un `blob:` ; le fichier est
 *   écrit dans le cache de l'app (pont `RcoachCacheFile`) puis proposé via la feuille de partage
 *   (Enregistrer dans Fichiers, Drive, email…).
 */
export async function saveFile(input: {
  bytes: Uint8Array
  filename: string
  mimeType: string
  shareTitle: string
  /** Texte joint au fichier dans la feuille de partage (app Android). */
  shareText?: string
}): Promise<SaveFileOutcome> {
  if (!Capacitor.isNativePlatform()) {
    downloadBlob(new Blob([input.bytes as BlobPart], { type: input.mimeType }), input.filename)
    return 'downloaded'
  }

  const { Share } = await import('@capacitor/share')
  const written = await getCacheFilePlugin().write({
    filename: input.filename,
    data: bytesToBase64(input.bytes),
  })
  await Share.share({
    title: input.shareTitle,
    ...(input.shareText ? { text: input.shareText } : {}),
    files: [written.uri],
    dialogTitle: input.shareTitle,
  })
  return 'shared'
}
