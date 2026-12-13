/** Package id — keep in sync with `capacitor.config.ts` `appId`. */
export const RCOACH_ANDROID_PACKAGE = 'com.rcoach.app'

/** Custom scheme deep link (fallback when App Links are not verified yet). */
export const RCOACH_ANDROID_VERIFY_SCHEME = 'com.rcoach.app'

export type AndroidVerifyOpenParams = {
  code: string
  flow?: 'signup' | 'reset'
  /** Public https host used by App Links / email redirects. */
  httpsHost?: string
}

/**
 * Custom-scheme URL that opens the Capacitor app on `/auth/verify`.
 * Prefer this as an explicit user tap target from the PWA fallback screen.
 */
export function buildAndroidVerifyCustomSchemeUrl({
  code,
  flow,
}: AndroidVerifyOpenParams): string {
  const params = new URLSearchParams({ code })
  if (flow) {
    params.set('flow', flow)
  }
  return `${RCOACH_ANDROID_VERIFY_SCHEME}://auth/verify?${params.toString()}`
}

/**
 * Android Intent URL that targets the installed app for the https App Link.
 * Works even before Digital Asset Links are fully verified (chooser / explicit package).
 */
export function buildAndroidVerifyIntentUrl({
  code,
  flow,
  httpsHost = 'rcoach.fr',
}: AndroidVerifyOpenParams): string {
  const params = new URLSearchParams({ code })
  if (flow) {
    params.set('flow', flow)
  }
  const pathAndQuery = `/auth/verify?${params.toString()}`
  return `intent://${httpsHost}${pathAndQuery}#Intent;scheme=https;package=${RCOACH_ANDROID_PACKAGE};end`
}

export function isAndroidUserAgent(userAgent: string) {
  return /Android/i.test(userAgent)
}

export function isIosUserAgent(userAgent: string) {
  return /iPhone|iPad|iPod/i.test(userAgent)
}

export function isNativeStoreUserAgent(userAgent: string) {
  return isAndroidUserAgent(userAgent) || isIosUserAgent(userAgent)
}
