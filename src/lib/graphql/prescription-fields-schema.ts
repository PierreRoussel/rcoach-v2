import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'

/**
 * Champs de prescription ajoutés par la migration session_import (notes, fourchette,
 * tempo, % 1RM, AMRAP, distance). Tant qu'elle n'est pas déployée, les lectures
 * retirent ces sélections plutôt que de casser la liste des modèles.
 */
export const PRESCRIPTION_FIELDS = [
  'notes',
  'reps_max',
  'tempo',
  'target_percent_1rm',
  'is_amrap',
  'distance_m',
] as const

let prescriptionFieldsAvailable: boolean | null = null

export function isPrescriptionFieldsSchemaAvailable() {
  return prescriptionFieldsAvailable !== false
}

export function markPrescriptionFieldsSchemaAvailable(available: boolean) {
  prescriptionFieldsAvailable = available
}

/** Test helper. */
export function resetPrescriptionFieldsSchemaCache() {
  prescriptionFieldsAvailable = null
}

export function isPrescriptionFieldsSchemaError(error: unknown): boolean {
  return PRESCRIPTION_FIELDS.some((field) => isGraphqlMissingFieldError(error, field))
}

const SET_FIELDS = PRESCRIPTION_FIELDS.filter((field) => field !== 'notes')

/**
 * Retire les sélections ajoutées. `notes` n'est retiré que juste avant un bloc
 * `exercise {` (ligne de modèle), pour ne pas toucher `workouts.notes`.
 */
export function stripPrescriptionFieldsSelection(query: string): string {
  const setPattern = new RegExp(`^[ \\t]*(?:${SET_FIELDS.join('|')})\\r?\\n`, 'gm')
  return query
    .replace(/^[ \t]*notes\r?\n(?=[ \t]*exercise \{)/gm, '')
    .replace(setPattern, '')
}
