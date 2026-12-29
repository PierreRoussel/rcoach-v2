import { COACH_ACTIVATION_PATH, COACH_LANDING_PATH } from '@/lib/coach/coach-access'

/** Safe in-app destinations after login / register (relative path + optional query). */
const ALLOWED_RETURN_TO_PREFIXES = ['/app', '/coach', '/cours', '/live', '/oauth/agent', '/roadmap'] as const

export const COACH_COCKPIT_RETURN_TO = '/coach'

/**
 * Pages du site vitrine → espace où l'utilisateur veut atterrir après connexion.
 * Une page absente de la table = destination par défaut (rôle / onboarding).
 */
const MARKETING_RETURN_TO: ReadonlyArray<{ path: string; returnTo: string }> = [
  // Intention d'activation : un athlète passe par l'onboarding coach, un coach va à l'ERP.
  { path: COACH_LANDING_PATH, returnTo: COACH_ACTIVATION_PATH },
  { path: '/modeles-seance', returnTo: '/app/sessions' },
  { path: '/application-nutrition', returnTo: '/app/diet' },
  { path: '/application-musculation', returnTo: '/app/workouts' },
]

function returnToPathname(returnTo: string): string {
  const withoutHash = returnTo.split('#')[0] ?? returnTo
  return withoutHash.split('?')[0] ?? withoutHash
}

function matchesPathPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`)
}

export function isAllowedPostAuthReturnPath(returnTo: string): boolean {
  if (!returnTo.startsWith('/') || returnTo.startsWith('//')) {
    return false
  }
  if (returnTo.includes('://') || returnTo.includes('\\')) {
    return false
  }

  const path = returnToPathname(returnTo)
  return ALLOWED_RETURN_TO_PREFIXES.some((prefix) => matchesPathPrefix(path, prefix))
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

/**
 * Intention de retour pour un lien « Connexion / Inscription » posé sur `href`
 * (pathname + query) :
 * - page protégée de l'app / ERP → on y revient telle quelle ;
 * - page du site vitrine connue → espace correspondant (ex. landing coach → `/coach`) ;
 * - sinon `undefined` (destination par défaut selon le profil).
 */
export function resolveAuthEntryReturnTo(href: string): string | undefined {
  if (isAllowedPostAuthReturnPath(href)) {
    return href
  }
  const path = returnToPathname(href)
  return MARKETING_RETURN_TO.find((entry) => matchesPathPrefix(path, entry.path))?.returnTo
}

/** `search` prêt à passer à un `<Link to="/auth/login|register">`. */
export function authEntrySearch(href: string): { returnTo?: string } {
  const returnTo = resolveAuthEntryReturnTo(href)
  return returnTo ? { returnTo } : {}
}

/**
 * Destination par défaut quand aucune intention n'est connue.
 * Coach « pur » → ERP ; sinon app (onboarding tant qu'il n'est pas terminé).
 */
export type DefaultAuthenticatedPath = '/app' | '/app/onboarding' | '/coach'

export function defaultPathForProfile(
  profile: { role?: string | null; onboarding_completed_at?: string | null } | null | undefined,
): DefaultAuthenticatedPath {
  if (!profile) return '/app/onboarding'
  if (profile.role === 'coach') return COACH_COCKPIT_RETURN_TO
  return profile.onboarding_completed_at ? '/app' : '/app/onboarding'
}

/*
 * Flux par redirection (Google OAuth) : l'URL de retour Nhost est fixe (`/auth/verify`),
 * l'intention voyage donc dans le stockage local du même navigateur / WebView.
 */
export const PENDING_RETURN_TO_KEY = 'rcoach_pending_return_to'
const PENDING_RETURN_TO_TTL_MS = 30 * 60_000

export function rememberPendingReturnTo(returnTo: string | undefined, now = Date.now()): void {
  try {
    if (!returnTo || !isAllowedPostAuthReturnPath(returnTo)) {
      localStorage.removeItem(PENDING_RETURN_TO_KEY)
      return
    }
    localStorage.setItem(PENDING_RETURN_TO_KEY, JSON.stringify({ returnTo, at: now }))
  } catch {
    // Stockage bloqué : on retombera sur la destination par défaut.
  }
}

/** Lit puis efface l'intention mémorisée (usage unique, expirée après 30 min). */
export function takePendingReturnTo(now = Date.now()): string | undefined {
  try {
    const raw = localStorage.getItem(PENDING_RETURN_TO_KEY)
    localStorage.removeItem(PENDING_RETURN_TO_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as { returnTo?: unknown; at?: unknown }
    if (typeof parsed.returnTo !== 'string' || typeof parsed.at !== 'number') return undefined
    if (now - parsed.at > PENDING_RETURN_TO_TTL_MS) return undefined
    return isAllowedPostAuthReturnPath(parsed.returnTo) ? parsed.returnTo : undefined
  } catch {
    return undefined
  }
}
