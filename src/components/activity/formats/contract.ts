import type { ComponentType, ReactNode } from 'react'

import type {
  ActivityDraft,
  ActivityFields,
  ActivityFormat,
  ActivityResult,
  ActivitySetup,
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
  /** Secondes avant le départ ; 0 une fois la séance lancée. Les gestes sont ignorés d'ici là. */
  startsIn: number
  /** Termine la séance, à l'instant `at` (ms) s'il est passé : un chrono fini écran verrouillé finit à l'heure. */
  finish: (at?: number) => void
}

export type SetupProps = {
  sportKey: string
  setup: ActivitySetup
  onChange: (setup: ActivitySetup) => void
}

/** Ce qu'un format sait en plus de la saisie ; `draft` est absent pour une séance déjà faite. */
export type FieldsContext = { sportKey: string; draft?: ActivityDraft }

export type FieldsProps = {
  fields: ActivityFields
  onChange: (fields: ActivityFields) => void
  /** Temps actif de la séance, ou durée tapée pour une séance déjà faite. */
  seconds: number
} & FieldsContext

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
  /** Écran « Préparer » avant le départ ; sans lui, le sport démarre aussitôt. */
  Setup?: ComponentType<SetupProps>
  /** `false` : ce sport n'a rien à régler, il démarre aussitôt avec `defaultSetup`. */
  hasSetup?: (sportKey: string) => boolean
  /** Réglages proposés la première fois ; ensuite, les derniers utilisés pour ce sport sont repris par-dessus. */
  defaultSetup?: (sportKey: string) => ActivitySetup
  /** Message si le réglage est inexploitable : il bloque le départ. */
  setupError?: (setup: ActivitySetup, sportKey: string) => string | null
  /** Compte à rebours avant le départ. */
  countdownSeconds?: (setup: ActivitySetup) => number
  /** Réglage confié à un écran existant (EMOM) : `run` le démarre et rend le chemin à ouvrir. */
  externalStart?: (setup: ActivitySetup) => { label: string; run: () => Promise<string> } | null
  /** Centre de l'écran en direct : le grand chiffre et l'empreinte qui se construit. */
  Live: ComponentType<LiveProps>
  /** Bouton central, entre Pause et Terminer. */
  LiveAction?: ComponentType<LiveProps>
  /** `true` : aucun geste propre au format, « Pause » prend la place du bouton central. */
  pauseIsMain?: (draft: ActivityDraft) => boolean
  /** Saisie facultative, à la fin et dans « Déjà faite » (distance, score…). */
  Fields?: ComponentType<FieldsProps>
  /** Message si la saisie est inexploitable : elle bloque l'enregistrement plutôt que de se perdre. */
  fieldsError?: (fields: ActivityFields, context: FieldsContext) => string | null
  /** Dessin de la séance, sans texte : purement décoratif, l'essentiel est écrit à côté. */
  Imprint: ComponentType<{ activity: ActivityView; size: number }>
  /** Remplace l'anneau d'effort en tête du récap ; l'effort rejoint alors les chiffres. */
  Headline?: ComponentType<RecapProps>
  /** Cartes propres au format, sous l'effort. */
  Recap?: ComponentType<RecapProps>
  /** Ce qui part en base ; `draft` est absent pour une séance déjà faite. */
  buildResult: (input: FieldsContext & { fields: ActivityFields }) => ActivityResult
  /** Une ligne : « 8,2 km en 45:19 ». */
  summary: (activity: ActivityView) => string
  /** Deux chiffres au plus, affichés après la durée. */
  stats?: (activity: ActivityView) => Array<{ label: string; value: ReactNode }>
}
