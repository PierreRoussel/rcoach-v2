import { generatePKCEPair } from '@nhost/nhost-js/auth'
import type { NhostClient, Session } from '@nhost/nhost-js'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'

import { resolvePublicAppOrigin } from '@/lib/app/public-origin'

import {
  clearPkceVerifier,
  persistPkceVerifier,
  readPkceVerifier,
} from './pkce-verifier-store'

export { PKCE_VERIFIER_KEY } from './pkce-verifier-store'

const pendingAuthCodeExchanges = new Map<string, Promise<Session>>()

export const PKCE_SESSION_MISSING_MESSAGE =
  'Session de vérification introuvable. Rouvrez le lien depuis le même navigateur (et la même origine) que celui où vous avez demandé le reset ou Google — évitez de mélanger localhost et 127.0.0.1, et les navigateurs intégrés des apps mail.'

export function isPkceSessionMissingError(error: unknown) {
  return error instanceof Error && error.message === PKCE_SESSION_MISSING_MESSAGE
}

export async function storePkceChallenge(): Promise<string> {
  const { verifier, challenge } = await generatePKCEPair()
  await persistPkceVerifier(verifier)
  return challenge
}

export function resolveOAuthRedirectOrigin() {
  const currentOrigin = window.location.origin
  const override = import.meta.env.VITE_OAUTH_REDIRECT_ORIGIN?.trim().replace(/\/$/, '')

  if (!override || override === currentOrigin) {
    return currentOrigin
  }

  // PKCE verifier is stored on the current origin — callback must land here too.
  if (import.meta.env.DEV) {
    console.warn(
      `[OAuth] VITE_OAUTH_REDIRECT_ORIGIN (${override}) differs from current origin (${currentOrigin}). Using current origin so PKCE can be verified.`,
    )
  }

  return currentOrigin
}

export function buildOAuthRedirectUrl() {
  return `${resolveOAuthRedirectOrigin()}/auth/verify`
}

export type OAuthProviderId = 'google' | 'apple'

export async function startOAuthProviderSignIn(
  nhost: NhostClient,
  provider: OAuthProviderId,
) {
  const codeChallenge = await storePkceChallenge()
  return nhost.auth.signInProviderURL(provider, {
    redirectTo: buildOAuthRedirectUrl(),
    codeChallenge,
  })
}

export async function startGoogleSignIn(nhost: NhostClient) {
  return startOAuthProviderSignIn(nhost, 'google')
}

export async function startAppleSignIn(nhost: NhostClient) {
  return startOAuthProviderSignIn(nhost, 'apple')
}

export async function redirectToOAuthProvider(
  nhost: NhostClient,
  provider: OAuthProviderId,
) {
  const redirectTo = buildOAuthRedirectUrl()
  const url = await startOAuthProviderSignIn(nhost, provider)

  if (!url.startsWith('http')) {
    throw new Error(
      'Configuration Nhost invalide (VITE_NHOST_SUBDOMAIN / VITE_NHOST_REGION). Rebuild l’app native avec .env.local.',
    )
  }

  if (import.meta.env.DEV) {
    console.info(
      `[OAuth] provider=${provider} redirectTo=${redirectTo} — add this exact URL in Nhost Dashboard → Authentication → URL Configuration → Allowed redirect URLs`,
    )
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await Browser.open({ url })
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      throw new Error(
        detail.includes('not implemented')
          ? 'Plugin navigateur indisponible. Réinstallez l’app depuis le store (version 2+).'
          : `Impossible d’ouvrir le navigateur OAuth (${detail}).`,
        { cause: error },
      )
    }
    return
  }

  window.location.href = url
}

export async function redirectToGoogleSignIn(nhost: NhostClient) {
  return redirectToOAuthProvider(nhost, 'google')
}

export async function redirectToAppleSignIn(nhost: NhostClient) {
  return redirectToOAuthProvider(nhost, 'apple')
}

export async function exchangeAuthCode(nhost: NhostClient, code: string) {
  const existing = pendingAuthCodeExchanges.get(code)
  if (existing) {
    return existing
  }

  const exchangePromise = (async () => {
    const codeVerifier = await readPkceVerifier()

    if (!codeVerifier) {
      throw new Error(PKCE_SESSION_MISSING_MESSAGE)
    }

    const response = await nhost.auth.tokenExchange({ code, codeVerifier })

    if (response.status !== 200 || response.body.session == null) {
      throw new Error('La vérification a échoué. Le lien est peut-être expiré.')
    }

    await clearPkceVerifier()
    return response.body.session
  })()

  pendingAuthCodeExchanges.set(code, exchangePromise)

  try {
    return await exchangePromise
  } catch (error) {
    pendingAuthCodeExchanges.delete(code)
    throw error
  }
}

/**
 * Origin baked into email links (verify / reset).
 *
 * - Capacitor / prod : never emit `https://localhost` — use {@link resolvePublicAppOrigin}
 *   (`VITE_PUBLIC_APP_URL`) so mail clients land on the public PWA.
 * - Vite local (http://localhost|127.0.0.1) : stay on the current origin so the PKCE
 *   verifier stored at signup is still readable when the link is opened.
 */
export function resolveEmailRedirectOrigin() {
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    const origin = window.location.origin
    if (isViteLocalDevOrigin(origin)) {
      return origin
    }
  }

  return resolvePublicAppOrigin()
}

/** http://localhost / 127.0.0.1 only — not Capacitor `https://localhost`. */
function isViteLocalDevOrigin(origin: string) {
  try {
    const { protocol, hostname } = new URL(origin)
    if (protocol !== 'http:') {
      return false
    }
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0'
  } catch {
    return false
  }
}

export async function requestPasswordResetEmail(nhost: NhostClient, email: string) {
  // No PKCE: Nhost redirects with `refreshToken` so the link works in any browser / mail app.
  // (PKCE remains required for Google OAuth — see startGoogleSignIn.)
  return nhost.auth.sendPasswordResetEmail({
    email,
    options: {
      redirectTo: `${resolveEmailRedirectOrigin()}/auth/verify?flow=reset`,
    },
  })
}

export function buildEmailVerificationRedirectUrl(flow: 'signup' = 'signup') {
  return `${resolveEmailRedirectOrigin()}/auth/verify?flow=${flow}`
}
