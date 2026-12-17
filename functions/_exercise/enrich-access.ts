/**
 * Droit de déclencher l'enrichissement d'un exercice (audit sécurité M6) :
 * l'auteur de l'exercice, ou un administrateur. Les exercices du catalogue public
 * (created_by nul) ne sont enrichis que par un administrateur.
 */
export type EnrichAccessExercise = { created_by: string | null } | null

export type EnrichAccessDecision =
  | { ok: true }
  | { ok: false; status: 403 | 404; error: string }

export function decideEnrichAccess(
  exercise: EnrichAccessExercise,
  userId: string,
  isAdmin: boolean,
): EnrichAccessDecision {
  if (!exercise) {
    return { ok: false, status: 404, error: 'Exercise not found.' }
  }
  if (isAdmin || (exercise.created_by !== null && exercise.created_by === userId)) {
    return { ok: true }
  }
  return { ok: false, status: 403, error: 'Forbidden.' }
}
