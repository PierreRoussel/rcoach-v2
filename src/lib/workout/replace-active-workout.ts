import { useActiveWorkoutStore } from '@/lib/workout/active-store'

export const REPLACE_ACTIVE_WORKOUT_MESSAGE =
  'Une séance est déjà en cours. L’abandonner pour démarrer celle-ci ?'

/**
 * Garde avant de démarrer une séance (plan coach, prescription, séance planifiée) :
 * sans elle, `startWorkoutFrom*` écrase silencieusement la séance en cours.
 * Retourne `false` si l'utilisateur refuse ; sinon annule la séance en cours.
 */
export async function confirmReplaceActiveWorkout(
  confirm: (message: string) => boolean = (message) => window.confirm(message),
): Promise<boolean> {
  const { startedAt, cancelWorkout } = useActiveWorkoutStore.getState()
  if (!startedAt) return true
  if (!confirm(REPLACE_ACTIVE_WORKOUT_MESSAGE)) return false
  await cancelWorkout()
  return true
}
