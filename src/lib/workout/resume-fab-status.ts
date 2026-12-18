import { formatClock } from '@/lib/workout/recap-metrics'

export type ResumeFabStatus = {
  /** Texte visible sous « Reprendre ». */
  detail: string | null
  /** Repos en cours : le bouton affiche le décompte. */
  resting: boolean
  /** Nom accessible du bouton. */
  ariaLabel: string
}

/**
 * Bouton « Reprendre » hors de l'écran séance : pendant le repos il affiche le
 * décompte (« Repos 0:45 »), sinon la durée écoulée de la séance.
 */
export function describeResumeFabStatus({
  sessionLabel,
  elapsed,
  isResting,
  restSecondsLeft,
}: {
  sessionLabel: string
  elapsed: string | null
  isResting: boolean
  restSecondsLeft: number
}): ResumeFabStatus {
  if (isResting && restSecondsLeft > 0) {
    const clock = formatClock(restSecondsLeft)
    return {
      detail: `Repos ${clock}`,
      resting: true,
      ariaLabel: `Reprendre ${sessionLabel}, repos : ${restSecondsLeft} s restantes`,
    }
  }

  return {
    detail: elapsed,
    resting: false,
    ariaLabel: `Reprendre ${sessionLabel}`,
  }
}
