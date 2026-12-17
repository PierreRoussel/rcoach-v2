import type { NhostClient } from '@nhost/nhost-js'
import type { Session } from '@nhost/nhost-js/auth'

/**
 * Establish a session from a refresh token embedded in an email verify/reset redirect
 * (Nhost non-PKCE mode: no codeChallenge at signup/reset → `?refreshToken=` on redirect).
 */
export async function establishSessionFromRefreshToken(
  nhost: NhostClient,
  refreshToken: string,
): Promise<Session> {
  const response = await nhost.auth.refreshToken({ refreshToken })

  if (response.status !== 200 || !response.body.accessToken || !response.body.refreshToken) {
    throw new Error('La vérification a échoué. Le lien est peut-être expiré.')
  }

  // Middleware usually persists `/token` responses; set explicitly for safety.
  nhost.sessionStorage.set(response.body)
  return response.body
}

/** Read refreshToken from search params or legacy hash (`#refreshToken=`). */
export function readRefreshTokenFromUrl(searchRefreshToken: string | undefined, hash: string) {
  if (searchRefreshToken?.trim()) {
    return searchRefreshToken.trim()
  }

  const normalized = hash.startsWith('#') ? hash.slice(1) : hash
  if (!normalized) {
    return null
  }

  return new URLSearchParams(normalized).get('refreshToken')?.trim() || null
}

/** Strip tokens from the address bar after a successful email verify. */
export function scrubSensitiveAuthParamsFromUrl() {
  if (typeof window === 'undefined') {
    return
  }

  const url = new URL(window.location.href)
  url.searchParams.delete('refreshToken')
  url.searchParams.delete('code')
  url.hash = ''
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`)
}
