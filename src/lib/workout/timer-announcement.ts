/**
 * Annonces lecteur d'écran des minuteurs de séance (repos, maintien).
 *
 * Le compteur visible change chaque seconde : on ne le met pas en `aria-live`.
 * À la place, une région `polite` reçoit un texte qui ne change qu'aux paliers
 * (début, 30 s, 10 s, fin), pour ne pas saturer la synthèse vocale.
 */

export type TimerAnnouncementKind = 'rest' | 'hold'

const MILESTONES = [30, 10] as const

const LABELS: Record<TimerAnnouncementKind, { start: string; remaining: string }> = {
  rest: { start: 'Repos', remaining: 'de repos restantes' },
  hold: { start: 'Maintien', remaining: 'de maintien restantes' },
}

function secondsLabel(seconds: number): string {
  return seconds > 1 ? `${seconds} secondes` : `${seconds} seconde`
}

/**
 * Texte de la région live pendant que le minuteur tourne. Constant entre deux paliers,
 * il ne change (et n'est donc annoncé) qu'au démarrage, à 30 s puis à 10 s.
 * Un palier n'est annoncé que s'il est strictement sous la durée cible
 * (un repos de 20 s n'annonce pas « 30 secondes restantes »).
 */
export function timerMilestoneAnnouncement({
  kind,
  secondsLeft,
  targetSeconds,
}: {
  kind: TimerAnnouncementKind
  secondsLeft: number
  targetSeconds: number
}): string {
  const labels = LABELS[kind]
  const target = Math.max(0, Math.round(targetSeconds))
  const left = Math.max(0, Math.round(secondsLeft))

  const reached = MILESTONES.filter((milestone) => milestone < target && left <= milestone)
  const current = reached.length > 0 ? Math.min(...reached) : null

  if (current == null) {
    return `${labels.start} : ${secondsLabel(target)}`
  }
  return `${secondsLabel(current)} ${labels.remaining}`
}

/** Texte annoncé quand le minuteur s'arrête (fin naturelle ou « Passer »). */
export function timerEndAnnouncement(
  kind: TimerAnnouncementKind,
  nextStepLabel?: string | null,
): string {
  if (kind === 'hold') {
    return 'Maintien terminé.'
  }
  const next = nextStepLabel?.trim()
  return next ? `Repos terminé. Série suivante : ${next}.` : 'Repos terminé.'
}
