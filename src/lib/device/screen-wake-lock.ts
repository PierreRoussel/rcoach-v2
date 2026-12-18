/**
 * Maintien de l'écran allumé (Screen Wake Lock API) — séance active.
 * Chrome / WebView Android récents ; no-op silencieux ailleurs.
 * Le navigateur relâche le verrou quand la page est masquée : on le reprend au retour.
 */

type WakeLockSentinelLike = {
  released: boolean
  release: () => Promise<void>
  addEventListener?: (type: 'release', listener: () => void) => void
}

type WakeLockNavigator = {
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> }
}

type VisibilityDocument = {
  visibilityState: DocumentVisibilityState
  addEventListener: (type: 'visibilitychange', listener: () => void) => void
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void
}

export function isScreenWakeLockSupported(nav: unknown = globalThis.navigator) {
  const wakeLock = (nav as WakeLockNavigator | undefined)?.wakeLock
  return typeof wakeLock?.request === 'function'
}

/** Active le maintien ; renvoie la fonction de libération (idempotente). */
export function holdScreenWakeLock(
  nav: unknown = globalThis.navigator,
  doc: VisibilityDocument | undefined = globalThis.document,
): () => void {
  if (!isScreenWakeLockSupported(nav) || !doc) {
    return () => {}
  }

  const wakeLock = (nav as Required<WakeLockNavigator>).wakeLock
  let sentinel: WakeLockSentinelLike | null = null
  let disposed = false
  let pending = false
  let retryAfterPending = false

  async function acquire() {
    if (disposed || pending || doc?.visibilityState !== 'visible') {
      return
    }
    if (sentinel && !sentinel.released) {
      return
    }
    pending = true
    try {
      const next = await wakeLock.request('screen')
      if (disposed) {
        void next.release().catch(() => {})
        return
      }
      sentinel = next
    } catch {
      // Refus (économie d'énergie, iframe, permission) : pas bloquant.
    } finally {
      pending = false
    }
    // Un retour au premier plan arrivé pendant la requête a été ignoré (`pending`) :
    // si elle a échoué ou que le verrou a déjà été relâché, on retente une fois
    // maintenant que la page est visible (revue F4).
    const shouldRetry = retryAfterPending
    retryAfterPending = false
    if (shouldRetry && !disposed && doc?.visibilityState === 'visible' && (!sentinel || sentinel.released)) {
      void acquire()
    }
  }

  function onVisibilityChange() {
    if (doc?.visibilityState === 'visible') {
      if (pending) {
        retryAfterPending = true
        return
      }
      void acquire()
    }
  }

  doc.addEventListener('visibilitychange', onVisibilityChange)
  void acquire()

  return () => {
    if (disposed) return
    disposed = true
    doc.removeEventListener('visibilitychange', onVisibilityChange)
    const current = sentinel
    sentinel = null
    if (current && !current.released) {
      void current.release().catch(() => {})
    }
  }
}
