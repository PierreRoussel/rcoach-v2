import { Capacitor } from '@capacitor/core'
import { toBlob } from 'html-to-image'

import { saveFile, type SaveFileOutcome } from '@/lib/device/save-file'
import { isShareCancelled } from '@/lib/social/share-friend-code'

/** Stories : maquette 360 × 640, export 1080 × 1920. */
export const STORY_EXPORT_PIXEL_RATIO = 3

export async function exportShareCardElement(
  element: HTMLElement,
  options: { pixelRatio?: number } = {},
): Promise<Blob> {
  // La police doit être chargée avant la capture, sinon repli système dans l'image.
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready
  }

  const blob = await toBlob(element, {
    pixelRatio: options.pixelRatio ?? 2,
    cacheBust: true,
    skipFonts: false,
  })

  if (!blob) {
    throw new Error("Impossible de générer l'image de partage.")
  }

  return blob
}

export type ShareImageOutcome = SaveFileOutcome | 'cancelled'

/** Une annulation n'affiche ni succès ni erreur. */
export const SHARE_OUTCOME_MESSAGES: Record<ShareImageOutcome, string | null> = {
  shared: 'Image partagée.',
  downloaded: 'Image enregistrée.',
  cancelled: null,
}

const DEFAULT_FILENAME = 'rcoach-seance.png'

/**
 * App Android : `navigator.share` y est absent et la WebView ne télécharge pas un `blob:`.
 * Le fichier passe par le cache de l'app, puis par la feuille de partage.
 */
async function saveImage(
  blob: Blob,
  input: { filename: string; title: string; text?: string },
): Promise<ShareImageOutcome> {
  try {
    return await saveFile({
      bytes: new Uint8Array(await blob.arrayBuffer()),
      filename: input.filename,
      mimeType: 'image/png',
      shareTitle: input.title,
      shareText: input.text,
    })
  } catch (error) {
    if (isShareCancelled(error)) {
      return 'cancelled'
    }
    throw error
  }
}

export function downloadShareImage(
  blob: Blob,
  options: { title: string; filename?: string },
): Promise<ShareImageOutcome> {
  return saveImage(blob, { title: options.title, filename: options.filename ?? DEFAULT_FILENAME })
}

/** À appeler dans la foulée du clic (image déjà prête) : certains navigateurs refusent sinon. */
export async function shareWorkoutImage(
  blob: Blob,
  options: { title: string; text?: string; filename?: string },
): Promise<ShareImageOutcome> {
  const { title, text, filename = DEFAULT_FILENAME } = options

  if (!Capacitor.isNativePlatform() && typeof navigator.share === 'function') {
    const shareData: ShareData = {
      title,
      text,
      files: [new File([blob], filename, { type: 'image/png' })],
    }
    if (!navigator.canShare || navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData)
        return 'shared'
      } catch (error) {
        if (isShareCancelled(error)) {
          return 'cancelled'
        }
        // Partage refusé par le navigateur : téléchargement en repli.
      }
    }
  }

  return saveImage(blob, { title, text, filename })
}

/** Convertit un fichier image en data URL (une URL blob: donnerait une image vide à l'export). */
export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Lecture de la photo impossible.'))
    reader.readAsDataURL(file)
  })
}
