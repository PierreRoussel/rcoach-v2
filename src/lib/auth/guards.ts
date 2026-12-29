import { redirect } from '@tanstack/react-router'

import { trackFunnelStep } from '@/lib/analytics/funnel'
import { waitForAuthBoot } from '@/lib/auth/auth-boot'
import { bootstrapAuthUserLocaleIfNeeded } from '@/lib/auth/auth-user-locale'
import {
  hasEnsuredProfileForUser,
  loadMyProfileCached,
  markProfileEnsuredForUser,
} from '@/lib/auth/guard-profile'
import {
  defaultPathForProfile,
  resolveAuthEntryReturnTo,
  resolveSafePostAuthReturnPath,
  type DefaultAuthenticatedPath,
} from '@/lib/auth/post-auth-redirect'
import { isAuthSessionFailure } from '@/lib/auth/session-failure'
import { ensureUserProfile } from '@/lib/onboarding/ensure-user-profile'
import {
  COACH_LANDING_PATH,
  COACH_WELCOME_PATH,
  coachSectionRedirect,
  coachWelcomeRedirect,
  hasActivationIntent,
} from '@/lib/coach/coach-access'
import { fetchMyCoachProfile } from '@/lib/coach/coach-profile-request'
import { isAdminProfile, isCoachProfile } from '@/lib/profile/roles'
import { nhost } from '@/lib/nhost/AuthProvider'

/** Contexte `beforeLoad` minimal : l'URL demandée sert d'intention de retour. */
type GuardContext = { location?: { href?: string } }

function loginRedirect(ctx?: GuardContext) {
  const href = ctx?.location?.href
  const returnTo = href ? resolveAuthEntryReturnTo(href) : undefined
  return redirect({ to: '/auth/login', search: returnTo ? { returnTo } : {} })
}

export async function requireAuth(ctx?: GuardContext) {
  await waitForAuthBoot()
  if (!nhost.getUserSession()) {
    throw loginRedirect(ctx)
  }
}

/** Creates public.profiles on first authenticated session (idempotent). */
export async function ensureAuthenticatedProfile() {
  const userId = nhost.getUserSession()?.user?.id
  if (!userId) {
    return
  }

  if (hasEnsuredProfileForUser(userId)) {
    return
  }

  await ensureUserProfile(nhost, userId)
  await bootstrapAuthUserLocaleIfNeeded(nhost, userId)
  markProfileEnsuredForUser(userId)
}

export async function requireAuthenticatedUser(ctx?: GuardContext) {
  await requireAuth(ctx)
  trackFunnelStep('signed_in')
  try {
    await ensureAuthenticatedProfile()
  } catch (error) {
    if (isRouterRedirect(error)) {
      throw error
    }
    // Session encore là = renouvellement impossible pour l'instant (réseau, service d'auth) :
    // le login renverrait aussitôt ici, en boucle. Un refus définitif efface la session.
    if (isAuthSessionFailure(error) && !nhost.getUserSession()) {
      throw loginRedirect(ctx)
    }
    // Soft-fail: avoid TanStack default "Something went wrong!" on cold-start
    // network blips; the profile row is usually already present for returning users.
    console.warn('ensureAuthenticatedProfile failed during route load', error)
  }
}

/**
 * ERP `/coach` : réservé aux coachs. Visiteurs et athlètes sont renvoyés vers la landing
 * de conversion du site (`COACH_LANDING_PATH`), jamais vers le login.
 */
export async function requireCoachProfile(ctx?: { search?: unknown }) {
  await waitForAuthBoot()
  const userId = nhost.getUserSession()?.user?.id
  if (!userId) {
    throw redirect({ to: COACH_LANDING_PATH })
  }

  await requireAuthenticatedUser()

  let profile: Awaited<ReturnType<typeof loadMyProfileCached>> = null
  try {
    profile = await loadMyProfileCached(nhost, userId)
  } catch (error) {
    if (isRouterRedirect(error)) {
      throw error
    }
    // Fail closed : sans profil lisible, pas d'ERP.
  }

  const activate = hasActivationIntent(ctx?.search)
  const target = coachSectionRedirect({ hasSession: true, profile, activate })
  if (target) {
    throw redirect({ to: target })
  }
  if (activate) {
    // Déjà coach : l'intention d'activation est sans objet, URL nettoyée.
    throw redirect({ to: '/coach', search: {} })
  }
}

/**
 * `/coach/bienvenue` : session requise (sinon login avec retour ici). Un coach dont
 * l'onboarding est terminé repart sur l'ERP ; tout autre compte connecté reste.
 */
export async function requireCoachWelcome() {
  await requireAuthenticatedUser({ location: { href: COACH_WELCOME_PATH } })
  const userId = nhost.getUserSession()?.user?.id
  if (!userId) return
  let profile: Awaited<ReturnType<typeof loadMyProfileCached>> = null
  let completedAt: string | null = null
  try {
    profile = await loadMyProfileCached(nhost, userId)
    if (isCoachProfile(profile)) {
      completedAt = (await fetchMyCoachProfile(nhost, userId))?.onboarding_completed_at ?? null
    }
  } catch (error) {
    if (isRouterRedirect(error)) throw error
    // Fail open : l'onboarding reste accessible (aucune donnée sensible).
  }
  const target = coachWelcomeRedirect({ profile, onboardingCompletedAt: completedAt })
  if (target) throw redirect({ to: target })
}

export async function redirectIfAuthenticated() {
  await redirectIfAuthenticatedWithReturn(undefined)
}

export async function redirectIfAuthenticatedWithReturn(returnTo?: string) {
  await waitForAuthBoot()
  if (!nhost.getUserSession()) {
    return
  }

  throw redirect({ to: await resolvePostAuthDestination(returnTo) })
}

/** Destination finale après authentification : intention sûre, sinon défaut du profil. */
export async function resolvePostAuthDestination(returnTo: string | undefined): Promise<string> {
  return resolveSafePostAuthReturnPath(returnTo, await resolveDefaultAuthenticatedPath())
}

export async function resolveDefaultAuthenticatedPath(): Promise<DefaultAuthenticatedPath> {
  const userId = nhost.getUserSession()?.user?.id

  if (!userId) {
    return '/app/onboarding'
  }

  try {
    // Missing profile row → treat as new user (must see onboarding).
    return defaultPathForProfile(await loadMyProfileCached(nhost, userId))
  } catch {
    // Prefer onboarding when status is unknown (new / just-verified users).
    // Completed users are redirected away once the profile loads on /app/onboarding.
    return '/app/onboarding'
  }
}

export function isAppOnboardingComplete(
  profile: { onboarding_completed_at?: string | null } | null | undefined,
) {
  return Boolean(profile?.onboarding_completed_at)
}

function isRouterRedirect(error: unknown) {
  return (
    typeof error === 'object' &&
    error != null &&
    'isRedirect' in error &&
    (error as { isRedirect?: boolean }).isRedirect === true
  )
}

export async function requireAppOnboardingComplete() {
  const session = nhost.getUserSession()
  const userId = session?.user?.id

  if (!userId) {
    return
  }

  try {
    const profile = await loadMyProfileCached(nhost, userId)

    if (!profile || !isAppOnboardingComplete(profile)) {
      throw redirect({ to: '/app/onboarding' })
    }
  } catch (error) {
    if (isRouterRedirect(error)) {
      throw error
    }

    // Unknown onboarding status → gate to onboarding rather than skipping it.
    throw redirect({ to: '/app/onboarding' })
  }
}

export async function redirectIfAppOnboardingComplete() {
  const session = nhost.getUserSession()
  const userId = session?.user?.id

  if (!userId) {
    return
  }

  try {
    const profile = await loadMyProfileCached(nhost, userId)

    if (isAppOnboardingComplete(profile)) {
      throw redirect({ to: '/app' })
    }
  } catch (error) {
    if (isRouterRedirect(error)) {
      throw error
    }

    // GraphQL unavailable or profile missing — stay on onboarding instead of blocking auth.
  }
}

export async function requireAdmin(ctx?: GuardContext) {
  await waitForAuthBoot()
  const session = nhost.getUserSession()
  const userId = session?.user?.id

  if (!userId) {
    throw loginRedirect(ctx)
  }

  try {
    const profile = await loadMyProfileCached(nhost, userId)

    if (!isAdminProfile(profile)) {
      throw redirect({ to: '/coach' })
    }
  } catch (error) {
    if (isRouterRedirect(error)) {
      throw error
    }

    throw redirect({ to: '/coach' })
  }
}

export { isAdminProfile } from '@/lib/profile/roles'
