/**
 * Suppresses benign "Skipped ViewTransition" rejections when TanStack Router
 * starts overlapping transitions (e.g. dialog close + programmatic navigate).
 */
export function installViewTransitionErrorGuard() {
  if (typeof document === 'undefined' || !('startViewTransition' in document)) {
    return
  }

  const nativeStartViewTransition = document.startViewTransition.bind(document)

  document.startViewTransition = function patchedStartViewTransition(
    ...args: Parameters<Document['startViewTransition']>
  ) {
    const transition = nativeStartViewTransition(...args)
    silenceSkippedTransition(transition)
    return transition
  }
}

/**
 * Une transition sautée rejette `ready`, `updateCallbackDone` et `finished` : sans
 * gestionnaire sur chacune, le navigateur journalise « Unhandled rejection AbortError:
 * Transition was skipped ». La navigation est appliquée quand même.
 */
export function silenceSkippedTransition(transition: Partial<ViewTransition> | null | undefined) {
  for (const promise of [transition?.ready, transition?.updateCallbackDone, transition?.finished]) {
    void promise?.catch(() => {
      // Another transition was already running — navigation still commits via the first one.
    })
  }
}
