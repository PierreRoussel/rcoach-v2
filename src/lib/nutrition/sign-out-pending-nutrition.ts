import { toast } from 'sonner'

import { summarizeNutritionSync } from '@/lib/graphql/nutrition-sync-queue'
import { requestConfirm } from '@/lib/ui/confirm-store'

export function pendingNutritionSignOutMessage(count: number) {
  return count > 1
    ? `${count} modifications de votre journal alimentaire ne sont pas encore envoyées. Si vous vous déconnectez maintenant, elles seront perdues.`
    : 'Une modification de votre journal alimentaire n’est pas encore envoyée. Si vous vous déconnectez maintenant, elle sera perdue.'
}

type PendingNutritionSignOutDeps = {
  userId: string | null
  /** Défaut : AlertDialog in-app (GlobalConfirmDialog). */
  confirm?: (count: number) => Promise<boolean>
  /** Rejoue la file (séances + nutrition) ; utilisé par « Synchroniser d'abord ». */
  sync: () => Promise<void>
  countPending?: (userId: string | null) => Promise<number>
  isOnline?: () => boolean
  notify?: { success: (message: string) => void; error: (message: string) => void }
}

async function countOwnedNutritionSync(userId: string | null) {
  const { pending, failed } = await summarizeNutritionSync(userId)
  return pending + failed
}

/**
 * La déconnexion efface les mutations nutrition non envoyées (`clearNutritionOfflineData`) :
 * s'il en reste, on le dit avant. « Se déconnecter quand même » → `true` ;
 * « Synchroniser d'abord » → envoi puis on reste connecté (`false`) avec le résultat.
 */
export async function confirmSignOutWithPendingNutrition({
  userId,
  confirm = (count) =>
    requestConfirm({
      title: 'Journal non synchronisé',
      description: pendingNutritionSignOutMessage(count),
      confirmLabel: 'Se déconnecter quand même',
      cancelLabel: 'Synchroniser d’abord',
      destructive: true,
    }),
  sync,
  countPending = countOwnedNutritionSync,
  isOnline = () => typeof navigator === 'undefined' || navigator.onLine,
  notify = toast,
}: PendingNutritionSignOutDeps): Promise<boolean> {
  const count = await countPending(userId)
  if (count === 0) return true
  if (await confirm(count)) return true

  if (!isOnline()) {
    notify.error('Hors ligne : reconnectez-vous au réseau pour envoyer votre journal, puis déconnectez-vous.')
    return false
  }
  try {
    await sync()
  } catch {
    // Le reste est compté ci-dessous.
  }
  const remaining = await countPending(userId)
  if (remaining === 0) {
    notify.success('Journal synchronisé. Vous pouvez vous déconnecter sans rien perdre.')
  } else {
    notify.error(
      `${remaining} modification${remaining > 1 ? 's' : ''} n’${remaining > 1 ? 'ont' : 'a'} pas pu être envoyée${remaining > 1 ? 's' : ''} : vous restez connecté.`,
    )
  }
  return false
}
