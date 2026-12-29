/**
 * Séances hors musculation : un sport appartient à un format, et un format décide de l'écran.
 * Contrat commun à tous les formats ; ce qui est propre à l'un d'eux vit dans
 * `src/components/activity/formats/<format>/`.
 */
export const ACTIVITY_FORMATS = ['distance', 'wod', 'class', 'match', 'free'] as const
export type ActivityFormat = (typeof ACTIVITY_FORMATS)[number]

/**
 * Journal horodaté : durée et repères s'en déduisent, donc une app tuée ne perd rien.
 * `mark` porte les gestes d'un format (`kind` lui appartient).
 */
export type ActivityEvent =
  | { type: 'start' | 'pause' | 'resume' | 'finish'; at: number }
  | { type: 'mark'; at: number; kind: string; value?: unknown }

export type ActivityEntry = 'live' | 'manual'

/** Valeurs saisies en plus du chrono (distance…). Clés choisies par le format. */
export type ActivityFields = Record<string, unknown>

/** Réglages choisis avant de démarrer (durée du WOD, objectif…). Clés choisies par le format. */
export type ActivitySetup = Record<string, unknown>

export type ActivityDraft = {
  id: 'current'
  userId?: string
  /** Envoyé comme `workouts.client_id` : l'enregistrement est idempotent. */
  clientId: string
  sportKey: string
  sportLabel: string
  format: ActivityFormat
  events: ActivityEvent[]
  setup?: ActivitySetup
  /** Compte à rebours : le premier événement est alors daté de la fin du décompte. */
  countdownSeconds?: number
  fields: ActivityFields
  perceivedEffort: number | null
}

/** `v` : version de la forme, pour relire les anciennes séances. */
export type ActivityDetails = { v: number } & Record<string, unknown>

export type ActivityResult = { distanceM?: number | null; details: ActivityDetails }

/** Ligne `workout_activities`. */
export type WorkoutActivity = {
  workout_id: string
  sport_key: string
  sport_label: string | null
  format: ActivityFormat
  entry: ActivityEntry
  moving_seconds: number
  distance_m: number | null
  details: ActivityDetails
  workout?: { started_at?: string; feedback?: { perceived_effort: number } | null } | null
}

/** Partie d'une activité qui suffit à dessiner son empreinte et son résumé. */
export type ActivityView = Pick<
  WorkoutActivity,
  'sport_key' | 'format' | 'moving_seconds' | 'distance_m' | 'details'
>
