/**
 * Envoi technique anonyme autorisé ? Muet en dev, en test et sous navigateur piloté, et si
 * la personne refuse la mesure. `testFlag` : opt-in des e2e, posé sur `window`.
 */
export function isAnonymousCollectionAllowed(testFlag: string): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  if ((window as unknown as Record<string, unknown>)[testFlag] === true) return true
  if (import.meta.env.DEV || navigator.webdriver) return false
  const signals = navigator as { globalPrivacyControl?: boolean; doNotTrack?: string | null }
  return signals.globalPrivacyControl !== true && signals.doNotTrack !== '1'
}
