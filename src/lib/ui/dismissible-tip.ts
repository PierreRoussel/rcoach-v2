/** Conseils « première utilisation » masquables, mémorisés par utilisateur (localStorage). */

export type TipStorage = Pick<Storage, 'getItem' | 'setItem'>

export type TipId =
  | 'meal-swipe-delete'
  | 'workout-reorder-set-options'
  | 'workout-simple-view'
  | 'diet-quick-add'
  | 'coach-next-steps'
  | 'home-first-steps'

export function tipStorageKey(tipId: TipId, userId: string) {
  return `rcoach:tip:${tipId}:${userId}`
}

function resolveStorage(storage?: TipStorage | null): TipStorage | null {
  if (storage !== undefined) return storage
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Sans utilisateur ni stockage : considéré masqué (on n'affiche rien plutôt que d'insister). */
export function isTipDismissed(
  tipId: TipId,
  userId: string | null | undefined,
  storage?: TipStorage | null,
) {
  const store = resolveStorage(storage)
  if (!userId || !store) return true
  try {
    return store.getItem(tipStorageKey(tipId, userId)) === '1'
  } catch {
    return true
  }
}

export function dismissTip(
  tipId: TipId,
  userId: string | null | undefined,
  storage?: TipStorage | null,
) {
  const store = resolveStorage(storage)
  if (!userId || !store) return
  try {
    store.setItem(tipStorageKey(tipId, userId), '1')
  } catch {
    // Stockage plein / navigation privée : le conseil reviendra, sans gravité.
  }
}
