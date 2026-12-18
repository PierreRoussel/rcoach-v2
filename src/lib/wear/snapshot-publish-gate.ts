import type { WearWatchStatus } from '@/lib/wear/wear-bridge'
import type { WorkoutSnapshot } from '@/lib/wear/workout-sync-protocol'

/** Interrogation de la montre tant qu'elle n'est pas trouvée. */
export const WATCH_SEARCH_POLL_MS = 1_000
/** Interrogation espacée une fois la montre connectée (détection de déconnexion). */
export const WATCH_CONNECTED_POLL_MS = 10_000
/**
 * Pendant le repos, la montre décompte localement (`startLocalRestTimer`) à
 * partir de chaque snapshot : une republication périodique suffit à corriger
 * une éventuelle dérive, inutile de publier à chaque seconde.
 */
export const REST_RESYNC_MS = 10_000

export function sameWatchStatus(a: WearWatchStatus, b: WearWatchStatus) {
  return (
    a.available === b.available && a.paired === b.paired && a.hasRcoachWear === b.hasRcoachWear
  )
}

/** Contenu du snapshot hors horodatage et hors décompte de repos (qui avance seul). */
export function snapshotContentKey(snapshot: WorkoutSnapshot): string {
  const { updatedAt: _updatedAt, restSecondsLeft: _restSecondsLeft, ...content } = snapshot
  return JSON.stringify(content)
}

type LastPublished = {
  key: string
  restSecondsLeft: number
  at: number
}

/**
 * Décide si un snapshot doit être envoyé à la montre : seulement si son contenu
 * change, si le repos a été modifié (écart > 1 s avec le décompte attendu), ou
 * pour une resynchronisation périodique pendant le repos.
 */
export function createSnapshotPublishGate(options?: {
  now?: () => number
  restResyncMs?: number
}) {
  const now = options?.now ?? (() => Date.now())
  const restResyncMs = options?.restResyncMs ?? REST_RESYNC_MS
  let last: LastPublished | null = null

  return {
    shouldPublish(snapshot: WorkoutSnapshot, force = false): boolean {
      const at = now()
      const key = snapshotContentKey(snapshot)
      const record = () => {
        last = { key, restSecondsLeft: snapshot.restSecondsLeft, at }
        return true
      }

      if (force || !last || last.key !== key) {
        return record()
      }

      if (!snapshot.isResting) {
        return false
      }

      const elapsedSeconds = Math.floor((at - last.at) / 1000)
      const expected = Math.max(last.restSecondsLeft - elapsedSeconds, 0)
      if (Math.abs(snapshot.restSecondsLeft - expected) > 1) {
        return record()
      }

      if (at - last.at >= restResyncMs) {
        return record()
      }

      return false
    },
    reset() {
      last = null
    },
  }
}

type SnapshotPublishGate = ReturnType<typeof createSnapshotPublishGate>

/**
 * Envoie le snapshot s'il passe la barrière. Un envoi raté (Data Layer indisponible)
 * oublie le dernier snapshot noté : sinon la montre resterait figée jusqu'au prochain
 * changement de contenu (revue F6). Renvoie `true` si le snapshot a été envoyé.
 */
export async function publishThroughGate(
  gate: SnapshotPublishGate,
  snapshot: WorkoutSnapshot,
  publish: (snapshot: WorkoutSnapshot) => Promise<void>,
  force = false,
): Promise<boolean> {
  if (!gate.shouldPublish(snapshot, force)) {
    return false
  }
  try {
    await publish(snapshot)
  } catch (error) {
    gate.reset()
    throw error
  }
  return true
}
