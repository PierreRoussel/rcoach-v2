/**
 * Drapeaux de repli de schéma (« colonne absente ») jamais définitifs :
 * un `false` est remis à `null` (revérification à la prochaine requête)
 * au retour au premier plan et au plus tard 10 min après avoir été posé.
 * Une app ouverte pendant la migration bascule ainsi sans redémarrage.
 */

export const SCHEMA_FLAG_REPROBE_MS = 10 * 60_000

export type SchemaFlag = {
  /** `true` sauf si la colonne est connue absente (et pas encore à revérifier). */
  isAvailable: () => boolean
  mark: (available: boolean) => void
  reset: () => void
  /** Valeur brute, pour les tests. */
  peek: () => boolean | null
}

type FlagState = {
  value: boolean | null
  falseAt: number | null
  onRecover?: () => void
  onReprobe?: () => void
}

const flags = new Set<FlagState>()

let now: () => number = () => Date.now()

/** Test helper : horloge injectable. */
export function setSchemaFlagClock(clock: (() => number) | null) {
  now = clock ?? (() => Date.now())
}

export function createSchemaFlag(options?: {
  /** Bascule `false → true` : la colonne vient d'apparaître. */
  onRecover?: () => void
  /** Drapeau remis à revérifier (premier plan / 10 min) : relancer la requête concernée. */
  onReprobe?: () => void
}): SchemaFlag {
  const state: FlagState = {
    value: null,
    falseAt: null,
    onRecover: options?.onRecover,
    onReprobe: options?.onReprobe,
  }
  flags.add(state)

  const expireIfStale = () => {
    if (
      state.value === false &&
      state.falseAt != null &&
      now() - state.falseAt >= SCHEMA_FLAG_REPROBE_MS
    ) {
      // `falseAt` gardé : la bascule false → true préviendra `onRecover`.
      state.value = null
    }
  }

  return {
    isAvailable: () => {
      expireIfStale()
      return state.value !== false
    },
    mark: (available) => {
      const wasUnavailable = state.value === false || state.falseAt != null
      state.value = available
      state.falseAt = available ? null : now()
      if (available && wasUnavailable) {
        state.onRecover?.()
      }
      if (!available && state.onReprobe && typeof setTimeout !== 'undefined') {
        // Personne ne relit ce drapeau d'elle-même : on relance au bout de 10 min.
        const markedAt = state.falseAt
        setTimeout(() => {
          if (state.value === false && state.falseAt === markedAt) {
            state.value = null
            state.onReprobe?.()
          }
        }, SCHEMA_FLAG_REPROBE_MS)
      }
    },
    reset: () => {
      state.value = null
      state.falseAt = null
    },
    peek: () => {
      expireIfStale()
      return state.value
    },
  }
}

/**
 * Remet à `null` les drapeaux à `false` (pas ceux à `true`). `falseAt` est
 * gardé pour détecter la bascule `false → true` et prévenir `onRecover`.
 */
export function reprobeSchemaFlags() {
  for (const state of flags) {
    if (state.value === false) {
      state.value = null
      state.onReprobe?.()
    }
  }
}

let installed = false

/** À appeler une fois au démarrage : premier plan Capacitor + `visibilitychange` web. */
export function installSchemaFallbackReprobe() {
  if (installed || typeof window === 'undefined') {
    return
  }
  installed = true

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      reprobeSchemaFlags()
    }
  })

  void import('@capacitor/core')
    .then(async ({ Capacitor }) => {
      if (!Capacitor.isNativePlatform()) {
        return
      }
      const { App } = await import('@capacitor/app')
      await App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          reprobeSchemaFlags()
        }
      })
    })
    .catch(() => undefined)
}
