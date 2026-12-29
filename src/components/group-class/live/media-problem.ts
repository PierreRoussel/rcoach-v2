import type { MediaProblem } from '@/lib/group-class/live/media'
import type { MediaKind } from '@/lib/group-class/live/types'

/** Pourquoi la caméra ou le micro ne s'ouvre pas, et quoi faire. */
export function mediaProblemText(kind: MediaKind, problem: MediaProblem, coach = false): string {
  const device = kind === 'camera' ? 'La caméra' : 'Le micro'
  if (problem === 'denied') {
    return coach
      ? `${device} est bloqué${kind === 'camera' ? 'e' : ''}. Autorisez RCoach dans les réglages du navigateur, puis réessayez.`
      : `${device} est bloqué${kind === 'camera' ? 'e' : ''}. Tu peux suivre sans, ou autoriser RCoach dans les réglages.`
  }
  if (problem === 'missing') return `${device} est introuvable sur cet appareil.`
  if (problem === 'busy') return `${device} est déjà utilisé${kind === 'camera' ? 'e' : ''} par une autre application.`
  return `${device} ne marche pas dans ce navigateur.`
}
