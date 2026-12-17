import { requestConfirm } from '@/lib/ui/confirm-store'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

export const REPLACE_ACTIVE_WORKOUT_MESSAGE =
  'Une séance est déjà en cours. L’abandonner pour démarrer celle-ci ?'

/**
 * Garde avant de démarrer une séance (plan coach, prescription, séance planifiée) :
 * sans elle, `startWorkoutFrom*` écrase silencieusement la séance en cours.
 * Retourne `false` si l'utilisateur refuse ; sinon annule la séance en cours.
 */
export async function confirmReplaceActiveWorkout(
  // P2-08 : AlertDialog in-app (GlobalConfirmDialog) plutôt que window.confirm.
  confirm: (message: string) => boolean | Promise<boolean> = (message) =>
    requestConfirm({
      title: 'Séance en cours',
      description: message,
      confirmLabel: 'Abandonner et démarrer',
      cancelLabel: 'Garder ma séance',
      destructive: true,
    }),
): Promise<boolean> {
  const { startedAt, cancelWorkout } = useActiveWorkoutStore.getState()
  if (!startedAt) return true
  if (!(await confirm(REPLACE_ACTIVE_WORKOUT_MESSAGE))) return false
  await cancelWorkout()
  return true
}

export const SIGN_OUT_ACTIVE_WORKOUT_MESSAGE =
  'Une séance est en cours : elle sera abandonnée si vous vous déconnectez.'

/** RS-P2-04 : avertit avant une déconnexion qui abandonnerait la séance en cours. */
export async function confirmSignOutWithActiveWorkout(
  confirm: (message: string) => boolean | Promise<boolean> = (message) =>
    requestConfirm({
      title: 'Séance en cours',
      description: message,
      confirmLabel: 'Se déconnecter',
      cancelLabel: 'Rester connecté',
      destructive: true,
    }),
): Promise<boolean> {
  if (!useActiveWorkoutStore.getState().startedAt) return true
  return Boolean(await confirm(SIGN_OUT_ACTIVE_WORKOUT_MESSAGE))
}
