import { redirect } from '@tanstack/react-router'

import { waitForAuthBoot } from '@/lib/auth/auth-boot'
import { bootstrapAuthUserLocaleIfNeeded } from '@/lib/auth/auth-user-locale'
import {
  hasEnsuredProfileForUser,
  loadMyProfileCached,
  markProfileEnsuredForUser,
} from '@/lib/auth/guard-profile'
import { resolveSafePostAuthReturnPath } from '@/lib/auth/post-auth-redirect'
import { isAuthSessionFailure } from '@/lib/auth/session-failure'
import { ensureUserProfile } from '@/lib/onboarding/ensure-user-profile'
import { COACH_LANDING_PATH, coachSectionRedirect } from '@/lib/coach/coach-access'
import { isAdminProfile } from '@/lib/profile/roles'
import { nhost } from '@/lib/nhost/AuthProvider'

export async function requireAuth() {
  await waitForAuthBoot()
  if (!nhost.getUserSession()) {
    throw redirect({ to: '/auth/login' })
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

export async function requireAuthenticatedUser() {
  await requireAuth()
  try {
    await ensureAuthenticatedProfile()
  } catch (error) {
    if (isRouterRedirect(error)) {
      throw error
    }
    if (isAuthSessionFailure(error)) {
      throw redirect({ to: '/auth/login' })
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
export async function requireCoachProfile() {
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

  const target = coachSectionRedirect({ hasSession: true, profile })
  if (target) {
    throw redirect({ to: target })
  }
}

export async function redirectIfAuthenticated() {
  await redirectIfAuthenticatedWithReturn(undefined)
}

export async function redirectIfAuthenticatedWithReturn(returnTo?: string) {
  await waitForAuthBoot()
  if (!nhost.getUserSession()) {
    return
  }

  const fallback = await resolveDefaultAuthenticatedPath()
  throw redirect({
    to: resolveSafePostAuthReturnPath(returnTo, fallback),
  })
}

export async function resolveDefaultAuthenticatedPath(): Promise<'/app' | '/app/onboarding'> {
  const session = nhost.getUserSession()
  const userId = session?.user?.id

  if (!userId) {
    return '/app/onboarding'
  }

  try {
    const profile = await loadMyProfileCached(nhost, userId)
    // Missing profile row → treat as new user (must see onboarding).
    if (!profile) {
      return '/app/onboarding'
    }
    return isAppOnboardingComplete(profile) ? '/app' : '/app/onboarding'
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

export async function requireAdmin() {
  await waitForAuthBoot()
  const session = nhost.getUserSession()
  const userId = session?.user?.id

  if (!userId) {
    throw redirect({ to: '/auth/login' })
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
