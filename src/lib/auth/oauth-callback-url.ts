export type OAuthCallbackSearch = {
  code?: string
  refreshToken?: string
  flow?: 'signup' | 'reset'
  error?: string
  errorDescription?: string
}

function isOAuthVerifyUrl(parsed: URL) {
  if (parsed.pathname === '/auth/verify' || parsed.pathname.endsWith('/auth/verify')) {
    return true
  }

  // Custom scheme: com.rcoach.app://auth/verify → host=auth, path=/verify
  return parsed.hostname === 'auth' && (parsed.pathname === '/verify' || parsed.pathname === '')
}

/**
 * Parse deep-link / Custom Tabs callback URLs that land on `/auth/verify`.
 * Supports `https://localhost/...`, `https://rcoach.fr/...`, and `com.rcoach.app://auth/verify`.
 */
export function parseOAuthCallbackUrl(url: string): OAuthCallbackSearch | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }

  if (!isOAuthVerifyUrl(parsed)) {
    return null
  }

  const flowParam = parsed.searchParams.get('flow')
  const flow = flowParam === 'signup' || flowParam === 'reset' ? flowParam : undefined
  const hashParams = new URLSearchParams(
    parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash,
  )

  return {
    code: parsed.searchParams.get('code') ?? undefined,
    refreshToken:
      parsed.searchParams.get('refreshToken') ??
      hashParams.get('refreshToken') ??
      undefined,
    flow,
    error: parsed.searchParams.get('error') ?? undefined,
    errorDescription: parsed.searchParams.get('error_description') ?? undefined,
  }
}
