import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'

import { isShareCancelled, type ShareOutcome } from '@/lib/social/share-friend-code'

/** Feuille de partage de l'appareil, sinon copie dans le presse-papiers. */
export async function shareClassLink(title: string, url: string): Promise<ShareOutcome | 'copied'> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title, url, dialogTitle: 'Partager le cours' })
      return 'shared'
    }
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, url })
      return 'shared'
    }
  } catch (error) {
    if (isShareCancelled(error)) return 'cancelled'
    throw error
  }
  await navigator.clipboard.writeText(url)
  return 'copied'
}
