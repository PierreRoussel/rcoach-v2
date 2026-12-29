import type { ComponentType, ReactNode } from 'react'

import type {
  ActivityDraft,
  ActivityFields,
  ActivityFormat,
  ActivityResult,
  ActivityView,
  WorkoutActivity,
} from '@/lib/activity/types'

export type LiveProps = {
  draft: ActivityDraft
  /** Temps actif, pauses déduites. */
  seconds: number
  paused: boolean
  /** Ajoute un repère au journal ; sans effet en pause. */
  mark: (kind: string, value?: unknown) => void
  undoMark: (kind: string) => void
}

export type FieldsProps = {
  fields: ActivityFields
  onChange: (fields: ActivityFields) => void
}

export type RecapProps = {
  activity: WorkoutActivity
  /** Séances précédentes du même sport, la plus récente d'abord. */
  previous: WorkoutActivity[]
}

/**
 * Emplacements qu'un format remplit. Tout le reste (choix du sport, chrono, pause, fin, ressenti,
 * enregistrement, historique) est commun et ne se réécrit pas.
 */
export type ActivityFormatDefinition = {
  format: ActivityFormat
  /** Jeton du thème, posé en `--sport` sur l'écran et sur l'empreinte. */
  color: string
  /** Centre de l'écran en direct : le grand chiffre et l'empreinte qui se construit. */
  Live: ComponentType<LiveProps>
  /** Bouton central, entre Pause et Terminer. */
  LiveAction?: ComponentType<LiveProps>
  /** Saisie facultative, à la fin et dans « Déjà faite » (distance, score…). */
  Fields?: ComponentType<FieldsProps>
  /** Message si la saisie est inexploitable : elle bloque l'enregistrement plutôt que de se perdre. */
  fieldsError?: (fields: ActivityFields) => string | null
  /** Dessin de la séance, sans texte : purement décoratif, l'essentiel est écrit à côté. */
  Imprint: ComponentType<{ activity: ActivityView; size: number }>
  /** Cartes propres au format, sous l'effort. */
  Recap?: ComponentType<RecapProps>
  /** Ce qui part en base ; `draft` est absent pour une séance déjà faite. */
  buildResult: (input: { draft?: ActivityDraft; fields: ActivityFields }) => ActivityResult
  /** Une ligne : « 8,2 km en 45:19 ». */
  summary: (activity: ActivityView) => string
  /** Deux chiffres au plus, affichés après la durée. */
  stats?: (activity: ActivityView) => Array<{ label: string; value: ReactNode }>
}
