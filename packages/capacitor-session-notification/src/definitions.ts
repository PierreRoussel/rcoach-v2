import type { PluginListenerHandle } from '@capacitor/core'

/** Série à faire, dans l'ordre où la notification les enchaîne. */
export type SessionNotificationStep = {
  exerciseIndex: number
  setIndex: number
  exerciseId: string
  /** Nom de l'exercice affiché. */
  title: string
  /** « Série 2/4 · 80 kg × 8 ». */
  detail: string
  /** Repos après cette série ; 0 : on enchaîne. */
  restSeconds: number
  /** Exercice chronométré : le bouton démarre un maintien de cette durée. */
  holdSeconds: number | null
}

export type SessionNotificationPhase = 'ready' | 'rest' | 'hold' | 'done' | 'info'

export type SessionNotificationPlan = {
  sessionId: string
  title: string
  phase: SessionNotificationPhase
  /** Fin du repos ou du maintien (epoch ms). */
  endsAt: number | null
  /** Durée visée du maintien en cours. */
  holdSeconds: number | null
  /** Phase « info » : texte seul, sans bouton (séance vide, EMOM). */
  infoText: string | null
  /** La première est la série en cours (ou celle qui suit le repos). */
  steps: SessionNotificationStep[]
}

/** Ce que la personne a fait depuis la notification, à rejouer dans la séance. */
export type SessionNotificationEvent = {
  id: number
  sessionId: string
  type: 'complete' | 'endRest' | 'startHold'
  /** Epoch ms. */
  at: number
  exerciseIndex?: number
  setIndex?: number
  exerciseId?: string
  durationSeconds?: number
}

export interface SessionNotificationPlugin {
  /** `accepted: false` : des actions attendent d'être lues, le plan n'a pas été pris. */
  update(options: { planJson: string }): Promise<{ accepted: boolean }>
  /** `opened` : l'app vient d'être ouverte en touchant la notification. */
  drain(): Promise<{ eventsJson: string; opened: boolean }>
  ack(options: { upTo: number }): Promise<void>
  clear(): Promise<void>
  addListener(eventName: 'sessionAction', listener: () => void): Promise<PluginListenerHandle>
}
