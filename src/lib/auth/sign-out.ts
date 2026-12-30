import { Capacitor } from '@capacitor/core'
import type { QueryClient } from '@tanstack/react-query'
import type { NhostClient } from '@nhost/nhost-js'

import { useActivityStore } from '@/lib/activity/activity-store'
import { RECENT_SETUP_KEY } from '@/lib/activity/recent-setup'
import { RECENT_SPORTS_KEY } from '@/lib/activity/recent-sports'
import { db } from '@/lib/db/dexie'
import { GOAL_SETUP_DRAFT_PREFIX } from '@/lib/goals/goal-setup-draft'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

type SignOutDeps = {
  nhost: Pick<NhostClient, 'getUserSession'> & {
    auth: Pick<NhostClient['auth'], 'signOut'>
    sessionStorage?: { remove: () => void }
  }
  queryClient: Pick<QueryClient, 'clear'>
  storage?: Pick<Storage, 'clear'> | null
  /** localStorage (préférences liées au compte, RS-P2-01). Défaut : window.localStorage. */
  localStore?: Pick<Storage, 'removeItem' | 'key' | 'length'> | null
  /** Suppression de compte : jeter aussi les mutations hors ligne de cet utilisateur. */
  discardPendingSync?: boolean
}

/**
 * Efface les données locales liées au compte courant : séance en cours, brouillons
 * d'import, caches nutrition, cache React Query et sessionStorage. La file de
 * synchronisation est conservée (entrées marquées `userId`, rejouées seulement pour
 * leur propriétaire) afin de ne pas perdre une séance enregistrée hors ligne.
 */
/**
 * RS-P2-01 : clés localStorage propres au compte (coaching d'objectif, essai,
 * Health Connect) : sans purge, elles s'appliquaient au compte suivant.
 */
export const USER_SCOPED_LOCAL_STORAGE_KEYS = [
  'goal-coaching-snooze-until',
  'goal-coaching-refusal-count',
  'trial-last-ended-at',
  'rcoach:health_connect_enabled',
  // Consentement aux données de santé (RGPD art. 9) : propre à la personne. Sans purge,
  // le compte suivant héritait de l'horodatage, repris dans son export RGPD.
  'rcoach:health_data_consent_at',
  RECENT_SETUP_KEY,
  RECENT_SPORTS_KEY,
]
export const USER_SCOPED_LOCAL_STORAGE_PREFIXES = [
  'trial-notification-opened:',
  // Correspondances d'import d'exercices (copie locale, la copie serveur reste).
  'rcoach:import-aliases:',
  // Historique de recherche d'aliments (noms saisis) et décision d'objectif calorique
  // adaptatif : clés par compte, mais restées sur l'appareil après la déconnexion.
  'food-search-history:',
  'adaptive-calorie-target:',
  // Dernière dépense annoncée (kcal) : donnée de santé propre au compte.
  'metabolism-announcement:',
  // Bandeaux de cours déjà lus et premier rappel d'ajout du cardio.
  'group-class:',
  // Étapes de l'objectif de poids déjà fêtées.
  'weight-goal-step:',
  // Première configuration en cours (poids, taille, âge…).
  GOAL_SETUP_DRAFT_PREFIX,
]

export function purgeUserScopedLocalStorage(
  store: Pick<Storage, 'removeItem' | 'key' | 'length'> | null | undefined,
) {
  if (!store) return
  try {
    const keys: string[] = []
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index)
      if (key) keys.push(key)
    }
    for (const key of keys) {
      if (
        USER_SCOPED_LOCAL_STORAGE_KEYS.includes(key) ||
        USER_SCOPED_LOCAL_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))
      ) {
        store.removeItem(key)
      }
    }
  } catch {
    // Stockage indisponible : rien à purger.
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export async function clearLocalUserData({
  queryClient,
  storage,
  localStore,
}: Pick<SignOutDeps, 'queryClient' | 'storage' | 'localStore'>) {
  await useActiveWorkoutStore
    .getState()
    .cancelWorkout()
    .catch(() => undefined)
  await useActivityStore.getState().discard()

  // Chargés à la demande : tracés GPS et rappels de cours n'existent que dans l'app Android.
  if (Capacitor.isNativePlatform()) {
    if (import.meta.env.MODE === 'android') {
      await import('@/lib/activity/gps/files')
        .then(({ clearTracks }) => clearTracks())
        .catch(() => undefined)
    }
    await import('@/lib/group-class/reminders')
      .then(({ syncClassReminders }) => syncClassReminders([]))
      .catch(() => undefined)
  }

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

  purgeUserScopedLocalStorage(localStore === undefined ? safeLocalStorage() : localStore)
}

/**
 * Déconnexion robuste : la révocation du refresh token est tentée mais n'empêche pas
 * la déconnexion locale (hors ligne, token déjà expiré).
 */
export async function signOutAndClearLocalData({
  nhost,
  queryClient,
  storage,
  localStore,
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
    localStore,
  })
}

function safeSessionStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}
