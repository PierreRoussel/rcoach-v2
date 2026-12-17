import type { NhostClient } from '@nhost/nhost-js'

import type { SyncQueueItem } from '@/lib/db/dexie'

/** Utilisateur de la session Nhost courante (null si déconnecté). */
export function resolveSyncQueueUserId(nhost: Pick<NhostClient, 'getUserSession'>): string | null {
  try {
    return nhost.getUserSession()?.user?.id ?? null
  } catch {
    return null
  }
}

/**
 * Une entrée de file ne doit être rejouée que pour son propriétaire : sinon la séance
 * d'un utilisateur déconnecté serait insérée dans le compte du suivant (preset Hasura
 * `user_id = X-Hasura-User-Id`). Les entrées historiques sans `userId` restent rejouées.
 */
export function isSyncItemOwnedBy(item: Pick<SyncQueueItem, 'userId'>, userId: string | null) {
  if (!userId) {
    return false
  }
  return item.userId == null || item.userId === userId
}
