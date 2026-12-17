import { useState } from 'react'

import {
  timerEndAnnouncement,
  timerMilestoneAnnouncement,
  type TimerAnnouncementKind,
} from '@/lib/workout/timer-announcement'

/**
 * Texte de la région `aria-live` d'un minuteur de séance : palier courant tant qu'il tourne,
 * puis annonce de fin quand il s'arrête. Le composant qui l'affiche doit rester monté
 * après la fin du minuteur pour que l'annonce de fin soit lue.
 */
export function useTimerAnnouncement({
  kind,
  active,
  secondsLeft,
  targetSeconds,
  nextStepLabel,
}: {
  kind: TimerAnnouncementKind
  active: boolean
  secondsLeft: number
  targetSeconds: number
  nextStepLabel?: string | null
}): string {
  const [prevActive, setPrevActive] = useState(active)
  const [endText, setEndText] = useState('')

  // Ajustement d'état pendant le rendu (motif React « stocker la valeur précédente »).
  if (active !== prevActive) {
    setPrevActive(active)
    setEndText(active ? '' : timerEndAnnouncement(kind, nextStepLabel))
  }

  if (active) {
    return timerMilestoneAnnouncement({ kind, secondsLeft, targetSeconds })
  }
  return endText
}
