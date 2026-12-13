/** Safe in-app destinations after login / register (relative path + optional query). */
const ALLOWED_RETURN_TO_PREFIXES = ['/app', '/coach', '/oauth/agent'] as const

export const COACH_COCKPIT_RETURN_TO = '/coach'

function returnToPathname(returnTo: string): string {
  const withoutHash = returnTo.split('#')[0] ?? returnTo
  return withoutHash.split('?')[0] ?? withoutHash
}

export function isAllowedPostAuthReturnPath(returnTo: string): boolean {
  if (!returnTo.startsWith('/') || returnTo.startsWith('//')) {
    return false
  }
  if (returnTo.includes('://')) {
    return false
  }

  const path = returnToPathname(returnTo)
  return ALLOWED_RETURN_TO_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  )
}

export function resolveSafePostAuthReturnPath(
  returnTo: string | undefined,
  fallback: string,
): string {
  if (returnTo && isAllowedPostAuthReturnPath(returnTo)) {
    return returnTo
  }
  return fallback
}