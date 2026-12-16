import type { QueryClient } from '@tanstack/react-query'
import type { NhostClient } from '@nhost/nhost-js'

import { db } from '@/lib/db/dexie'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

type SignOutDeps = {
  nhost: Pick<NhostClient, 'getUserSession'> & {
    auth: Pick<NhostClient['auth'], 'signOut'>
    sessionStorage?: { remove: () => void }
  }
  queryClient: Pick<QueryClient, 'clear'>
  storage?: Pick<Storage, 'clear'> | null
  /** Suppression de compte : jeter aussi les mutations hors ligne de cet utilisateur. */
  discardPendingSync?: boolean
}

/**
 * Efface les données locales liées au compte courant : séance en cours, brouillons
 * d'import, caches nutrition, cache React Query et sessionStorage. La file de
 * synchronisation est conservée (entrées marquées `userId`, rejouées seulement pour
 * leur propriétaire) afin de ne pas perdre une séance enregistrée hors ligne.
 */
export async function clearLocalUserData({
  queryClient,
  storage,
}: Pick<SignOutDeps, 'queryClient' | 'storage'>) {
  await useActiveWorkoutStore
    .getState()
    .cancelWorkout()
    .catch(() => undefined)

  await Promise.all([
    // Une séance terminée en attente d'enregistrement (« saving ») est conservée :
    // elle porte son propriétaire et n'est renvoyée que pour lui (RS-P0-02).
    db.activeDraft.delete('current').catch(() => undefined),
    ...[db.importDrafts, db.nutritionDayCache, db.foodsCache].map((table) =>
      table.clear().catch(() => undefined),
    ),
  ])

  queryClient.clear()

  try {
    storage?.clear()
  } catch {
    // Stockage indisponible (mode privé) : rien à effacer.
  }
}

/**
 * Déconnexion robuste : la révocation du refresh token est tentée mais n'empêche pas
 * la déconnexion locale (hors ligne, token déjà expiré).
 */
export async function signOutAndClearLocalData({
  nhost,
  queryClient,
  storage,
  discardPendingSync = false,
}: SignOutDeps) {
  const session = nhost.getUserSession()
  const userId = session?.user?.id ?? null
  if (session?.refreshTokenId) {
    try {
      await nhost.auth.signOut({ refreshToken: session.refreshTokenId })
    } catch {
      // Best-effort : la session locale est effacée quoi qu'il arrive.
    }
  }

  try {
    // Le SDK n'efface la session locale que si `/signout` répond : hors ligne,
    // l'utilisateur restait connecté après « Se déconnecter ».
    nhost.sessionStorage?.remove()
  } catch {
    // ignore
  }

  if (discardPendingSync && userId) {
    await db.syncQueue
      .filter((item) => item.userId === userId)
      .delete()
      .catch(() => undefined)
  }

  await clearLocalUserData({
    queryClient,
    storage: storage === undefined ? safeSessionStorage() : storage,
  })
}

function safeSessionStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}
