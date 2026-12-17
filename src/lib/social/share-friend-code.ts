import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported'

export function buildFriendCodeShareText(code: string) {
  return `Ajoute-moi sur RCoach avec mon code ami : ${code}`
}

/** L'utilisateur a fermé la feuille de partage : pas une erreur à afficher. */
export function isShareCancelled(error: unknown) {
  if (!(error instanceof Error)) {
    return false
  }
  return error.name === 'AbortError' || /cancel/i.test(error.message)
}

/** Feuille de partage native (Capacitor) ou Web Share ; « unsupported » sinon. */
export async function shareFriendCode(code: string): Promise<ShareOutcome> {
  const text = buildFriendCodeShareText(code)

  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title: 'Mon code ami RCoach', text, dialogTitle: 'Partager mon code ami' })
      return 'shared'
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title: 'Mon code ami RCoach', text })
      return 'shared'
    }
  } catch (error) {
    if (isShareCancelled(error)) {
      return 'cancelled'
    }
    throw error
  }

  return 'unsupported'
}

/** Partage possible sur cet appareil (sinon on n'affiche pas le bouton). */
export function canShareText() {
  return (
    Capacitor.isNativePlatform() ||
    (typeof navigator !== 'undefined' && typeof navigator.share === 'function')
  )
}
