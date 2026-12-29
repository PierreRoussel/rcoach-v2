import type { QueryClient } from '@tanstack/react-query'
import type { NhostClient } from '@nhost/nhost-js'
import { toast } from 'sonner'

import { buildCopy, copyFilename } from '@/lib/cycle/copy-file'
import { clearPrivateData, readPrivateData, setPrivate, usePrivateStore } from '@/lib/cycle/private-store'
import { keyOf } from '@/lib/cycle/view'
import { saveFile } from '@/lib/device/save-file'
import { DELETE_MY_WORKOUT_ADJUSTMENTS } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { isShareCancelled } from '@/lib/social/share-friend-code'
import { requestConfirm } from '@/lib/ui/confirm-store'

/** Active le suivi après accord, sur ce téléphone seulement. */
export async function activateCycle(patch: Parameters<typeof setPrivate>[0] = {}) {
  const saved = await setPrivate({ ...patch, active: true, consentAt: new Date().toISOString() })
  // Sur le web, le navigateur peut vider ces données s'il manque de place : on lui demande de les garder.
  if (saved) void navigator.storage?.persist?.().catch(() => undefined)
  return saved
}

export async function exportCycleCopy(): Promise<boolean> {
  const today = keyOf(new Date())
  try {
    await saveFile({
      bytes: new TextEncoder().encode(buildCopy(usePrivateStore.getState(), today)),
      filename: copyFilename(today),
      mimeType: 'application/json',
      shareTitle: 'Ma copie RCoach',
    })
  } catch (error) {
    if (!isShareCancelled(error)) toast.error('La copie n’a pas pu être créée. Réessayez.')
    return false
  }
  await setPrivate({ lastExport: today, copySuggested: true })
  toast('Ce fichier n’est pas protégé. Gardez-le dans un endroit sûr.')
  return true
}

/** Mentions « séance allégée » en ligne ; `false` : à refaire au retour du réseau. */
export async function eraseWorkoutMarkers(nhost: NhostClient, queryClient: QueryClient, userId: string) {
  try {
    await graphqlRequest(nhost, DELETE_MY_WORKOUT_ADJUSTMENTS, { userId })
  } catch (error) {
    // Table pas encore déployée : aucune mention n'existe.
    if (!isGraphqlMissingFieldError(error, 'delete_workout_adjustments')) return false
  }
  for (const key of ['workouts', 'exercise-performance', 'template-set-history']) {
    void queryClient.invalidateQueries({ queryKey: [key] })
  }
  return true
}

/** Avant la déconnexion : garder (par défaut) ou effacer le suivi de cet appareil. */
export async function askKeepPrivateData(userId: string | null) {
  if (!userId) return
  const data = await readPrivateData(userId)
  if (!data?.active && !data?.periods?.length) return
  const erase = await requestConfirm({
    title: 'Garder mon suivi sur cet appareil ?',
    description:
      'Vos dates restent rangées avec votre compte et réapparaissent à votre retour. Si vous partagez cet appareil, vous pouvez les effacer. C’est définitif.',
    confirmLabel: 'L’effacer',
    cancelLabel: 'Garder mon suivi',
    destructive: true,
  })
  if (erase) await clearPrivateData(userId)
}
