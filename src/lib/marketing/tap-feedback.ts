/** Micro-vibration au tap (Android / navigateurs compatibles), silencieuse ailleurs. */
export function tapFeedback(durationMs = 8): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs)
    }
  } catch {
    // ignore
  }
}
