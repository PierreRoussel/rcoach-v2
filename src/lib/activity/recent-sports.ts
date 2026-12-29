/** Derniers sports pratiqués sur cet appareil, pour les proposer en premier. */
export const RECENT_SPORTS_KEY = 'rcoach:recent-sports'
const MAX_RECENT = 6

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function readRecentSports(store: Store = localStorage): string[] {
  try {
    const value: unknown = JSON.parse(store.getItem(RECENT_SPORTS_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : []
  } catch {
    return []
  }
}

export function rememberSport(key: string, store: Store = localStorage) {
  try {
    const next = [key, ...readRecentSports(store).filter((item) => item !== key)].slice(0, MAX_RECENT)
    store.setItem(RECENT_SPORTS_KEY, JSON.stringify(next))
  } catch {
    // Stockage indisponible : l'ordre du catalogue suffit.
  }
}
