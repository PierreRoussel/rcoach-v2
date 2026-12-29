import type { ActivitySetup } from '@/lib/activity/types'

/** Dernier réglage de départ par sport, sur cet appareil. */
export const RECENT_SETUP_KEY = 'rcoach:activity-setup'

type Store = Pick<Storage, 'getItem' | 'setItem'>

function readAll(store: Store): Record<string, ActivitySetup> {
  try {
    const value: unknown = JSON.parse(store.getItem(RECENT_SETUP_KEY) ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, ActivitySetup>) : {}
  } catch {
    return {}
  }
}

export function readRecentSetup(sportKey: string, store: Store = localStorage): ActivitySetup {
  const setup = readAll(store)[sportKey]
  return setup && typeof setup === 'object' && !Array.isArray(setup) ? setup : {}
}

export function rememberSetup(sportKey: string, setup: ActivitySetup, store: Store = localStorage) {
  try {
    store.setItem(RECENT_SETUP_KEY, JSON.stringify({ ...readAll(store), [sportKey]: setup }))
  } catch {
    // Stockage indisponible : les réglages proposés suffisent.
  }
}
