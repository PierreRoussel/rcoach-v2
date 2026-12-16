import { exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'

/**
 * Identité locale d'une ligne d'exercice (séance active / éditeur de modèle).
 * Permet d'avoir plusieurs fois le même mouvement (ex. Squat barre + Squat haltères).
 * Jamais envoyée à Hasura.
 */

type WithLineKey = { lineKey?: string | null }

export function createLineKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function ensureLineKey<T extends WithLineKey>(entry: T): T & { lineKey: string } {
  if (entry.lineKey) {
    return entry as T & { lineKey: string }
  }
  return { ...entry, lineKey: createLineKey() }
}

/** Complète les lignes sans `lineKey` (brouillons Dexie d'une version précédente). */
export function ensureLineKeys<T extends WithLineKey>(
  entries: readonly T[],
): Array<T & { lineKey: string }> {
  return entries.map((entry) => ensureLineKey(entry))
}

/** Clé UI d'une ligne ; repli sur l'index si la ligne n'a pas encore de `lineKey`. */
export function lineKeyOf(entry: WithLineKey, index: number): string {
  return entry.lineKey || `line-index-${index}`
}

/** Retire `lineKey` avant tout envoi serveur. */
export function stripLineKey<T extends WithLineKey>(entry: T): Omit<T, 'lineKey'> {
  const rest = { ...entry }
  delete rest.lineKey
  return rest
}

export const DUPLICATE_LINE_TOAST = 'Déjà dans la séance'

/** Une autre ligne a-t-elle le même mouvement et le même équipement ? (autorisé, on prévient). */
export function hasDuplicateInstance(
  lines: ReadonlyArray<{ exerciseId: string; equipment?: string | null }>,
  exerciseId: string,
  equipment: string | null | undefined,
  ignoreIndex?: number,
): boolean {
  const instanceKey = exerciseInstanceKey(exerciseId, equipment)
  return lines.some(
    (line, index) =>
      index !== ignoreIndex && exerciseInstanceKey(line.exerciseId, line.equipment) === instanceKey,
  )
}
