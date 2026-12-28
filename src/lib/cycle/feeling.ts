import { setPrivate, usePrivateStore, type Feeling } from '@/lib/cycle/private-store'
import { keyOf } from '@/lib/cycle/view'

/** Séances démarrées de suite sans répondre avant que la question s'efface d'elle-même. */
export const FEELING_IGNORED_LIMIT = 5

export function useTodayFeeling(): Feeling | null {
  return usePrivateStore((state) => (state.feelingDate === keyOf(new Date()) ? state.feeling : null))
}

/** Effet d'un démarrage de séance sur la question ; `null` si rien ne change. */
export function feelingAfterStart(
  state: { ready: boolean; feelingHidden: boolean; feelingIgnored: number; feelingDate: string | null; feeling: Feeling | null },
  today: string,
) {
  if (!state.ready || state.feelingHidden) return null
  if (state.feelingDate === today && state.feeling) {
    return state.feelingIgnored > 0 ? { feelingIgnored: 0 } : null
  }
  const feelingIgnored = state.feelingIgnored + 1
  return feelingIgnored >= FEELING_IGNORED_LIMIT ? { feelingIgnored: 0, feelingHidden: true } : { feelingIgnored }
}

export async function noteSessionStarted() {
  const patch = feelingAfterStart(usePrivateStore.getState(), keyOf(new Date()))
  if (patch) await setPrivate(patch)
}
