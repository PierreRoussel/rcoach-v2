import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const {
  loadMyProfileCachedMock,
  getUserSessionMock,
  redirectMock,
  ensureUserProfileMock,
  hasEnsuredProfileForUserMock,
  markProfileEnsuredForUserMock,
  bootstrapAuthUserLocaleIfNeededMock,
} = vi.hoisted(() => ({
  loadMyProfileCachedMock: vi.fn(),
  getUserSessionMock: vi.fn(),
  redirectMock: vi.fn((input: { to: string; search?: Record<string, string> }) => {
    const error = Object.assign(new Error('REDIRECT'), {
      isRedirect: true,
      to: input.to,
      search: input.search,
    })
    throw error
  }),
  ensureUserProfileMock: vi.fn(),
  hasEnsuredProfileForUserMock: vi.fn(() => true),
  markProfileEnsuredForUserMock: vi.fn(),
  bootstrapAuthUserLocaleIfNeededMock: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  redirect: redirectMock,
}))

vi.mock('@/lib/nhost/AuthProvider', () => ({
  nhost: {
    getUserSession: getUserSessionMock,
  },
}))

vi.mock('@/lib/auth/guard-profile', () => ({
  hasEnsuredProfileForUser: hasEnsuredProfileForUserMock,
  loadMyProfileCached: loadMyProfileCachedMock,
  markProfileEnsuredForUser: markProfileEnsuredForUserMock,
}))

vi.mock('@/lib/onboarding/ensure-user-profile', () => ({
  ensureUserProfile: ensureUserProfileMock,
}))

const { fetchMyCoachProfileMock } = vi.hoisted(() => ({ fetchMyCoachProfileMock: vi.fn() }))
vi.mock('@/lib/coach/coach-profile-request', () => ({
  fetchMyCoachProfile: fetchMyCoachProfileMock,
}))

vi.mock('@/lib/auth/auth-user-locale', () => ({
  bootstrapAuthUserLocaleIfNeeded: bootstrapAuthUserLocaleIfNeededMock,
}))

import { markAuthBootReady, resetAuthBootForTests } from '@/lib/auth/auth-boot'
import {
  isAppOnboardingComplete,
  requireAppOnboardingComplete,
  requireAuth,
  requireAdmin,
  requireAuthenticatedUser,
  requireCoachProfile,
  requireCoachWelcome,
  resolveDefaultAuthenticatedPath,
  resolvePostAuthDestination,
} from '@/lib/auth/guards'

describe('isAppOnboardingComplete', () => {
  it('is false when the timestamp is missing', () => {
    expect(isAppOnboardingComplete(null)).toBe(false)
    expect(isAppOnboardingComplete({ onboarding_completed_at: null })).toBe(false)
  })

  it('is true when the timestamp is set', () => {
    expect(
      isAppOnboardingComplete({ onboarding_completed_at: '2026-01-01T00:00:00.000Z' }),
    ).toBe(true)
  })
})

describe('requireAuth boot gate', () => {
  beforeEach(() => {
    resetAuthBootForTests()
    getUserSessionMock.mockReset()
    redirectMock.mockClear()
  })

  afterEach(() => {
    resetAuthBootForTests()
  })

  it('waits for auth boot before redirecting unauthenticated users', async () => {
    getUserSessionMock.mockReturnValue(null)

    let rejected: unknown
    const pending = requireAuth().catch((error: unknown) => {
      rejected = error
    })

    await Promise.resolve()
    expect(rejected).toBeUndefined()

    markAuthBootReady()
    await pending

    expect(rejected).toMatchObject({ isRedirect: true, to: '/auth/login' })
  })

  it('keeps the requested app URL as returnTo on the login redirect', async () => {
    getUserSessionMock.mockReturnValue(null)
    markAuthBootReady()

    await expect(
      requireAuth({ location: { href: '/app/diet?date=2026-12-15' } }),
    ).rejects.toMatchObject({
      to: '/auth/login',
      search: { returnTo: '/app/diet?date=2026-12-15' },
    })
  })
})

describe('requireAuthenticatedUser', () => {
  beforeEach(() => {
    resetAuthBootForTests()
    markAuthBootReady()
    getUserSessionMock.mockReset()
    ensureUserProfileMock.mockReset()
    hasEnsuredProfileForUserMock.mockReset()
    markProfileEnsuredForUserMock.mockReset()
    bootstrapAuthUserLocaleIfNeededMock.mockReset()
    redirectMock.mockClear()
    hasEnsuredProfileForUserMock.mockReturnValue(false)
  })

  afterEach(() => {
    resetAuthBootForTests()
  })

  it('redirects to login on session/JWT failures instead of throwing', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    ensureUserProfileMock.mockImplementation(async () => {
      getUserSessionMock.mockReturnValue(null)
      throw new Error('Session expirée. Reconnectez-vous.')
    })

    await expect(requireAuthenticatedUser()).rejects.toMatchObject({
      isRedirect: true,
      to: '/auth/login',
    })
  })

  it('keeps the user in the app when the JWT expired but the session is still held', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    ensureUserProfileMock.mockRejectedValue(new Error('Could not verify JWT: JWTExpired'))

    await expect(requireAuthenticatedUser()).resolves.toBeUndefined()
    expect(redirectMock).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('soft-fails non-auth profile errors so cold start does not hit the error UI', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    ensureUserProfileMock.mockRejectedValue(new Error('network timeout'))

    await expect(requireAuthenticatedUser()).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('resolveDefaultAuthenticatedPath', () => {
  afterEach(() => {
    loadMyProfileCachedMock.mockReset()
    getUserSessionMock.mockReset()
  })

  it('sends new users without onboarding to /app/onboarding', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    loadMyProfileCachedMock.mockResolvedValue({
      id: 'user-1',
      onboarding_completed_at: null,
    })

    await expect(resolveDefaultAuthenticatedPath()).resolves.toBe('/app/onboarding')
  })

  it('sends completed users to /app', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    loadMyProfileCachedMock.mockResolvedValue({
      id: 'user-1',
      onboarding_completed_at: '2026-01-01T00:00:00.000Z',
    })

    await expect(resolveDefaultAuthenticatedPath()).resolves.toBe('/app')
  })

  it('sends coach-only accounts to the coach ERP', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    loadMyProfileCachedMock.mockResolvedValue({
      id: 'user-1',
      role: 'coach',
      onboarding_completed_at: null,
    })

    await expect(resolveDefaultAuthenticatedPath()).resolves.toBe('/coach')
  })

  it('defaults to onboarding when the profile is missing or the fetch fails', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    loadMyProfileCachedMock.mockResolvedValueOnce(null)
    await expect(resolveDefaultAuthenticatedPath()).resolves.toBe('/app/onboarding')

    loadMyProfileCachedMock.mockRejectedValueOnce(new Error('network'))
    await expect(resolveDefaultAuthenticatedPath()).resolves.toBe('/app/onboarding')
  })
})

describe('requireAppOnboardingComplete', () => {
  afterEach(() => {
    loadMyProfileCachedMock.mockReset()
    getUserSessionMock.mockReset()
    redirectMock.mockClear()
  })

  it('redirects incomplete or missing profiles to onboarding', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    loadMyProfileCachedMock.mockResolvedValue({
      id: 'user-1',
      onboarding_completed_at: null,
    })

    await expect(requireAppOnboardingComplete()).rejects.toMatchObject({
      isRedirect: true,
      to: '/app/onboarding',
    })
  })

  it('redirects to onboarding when profile status cannot be loaded', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    loadMyProfileCachedMock.mockRejectedValue(new Error('graphql down'))

    await expect(requireAppOnboardingComplete()).rejects.toMatchObject({
      isRedirect: true,
      to: '/app/onboarding',
    })
  })

  it('allows completed profiles through', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    loadMyProfileCachedMock.mockResolvedValue({
      id: 'user-1',
      onboarding_completed_at: '2026-01-01T00:00:00.000Z',
    })

    await expect(requireAppOnboardingComplete()).resolves.toBeUndefined()
  })
})

describe('resolvePostAuthDestination', () => {
  afterEach(() => {
    loadMyProfileCachedMock.mockReset()
    getUserSessionMock.mockReset()
  })

  it('honours a safe returnTo and falls back to the profile default otherwise', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'user-1' } })
    loadMyProfileCachedMock.mockResolvedValue({
      id: 'user-1',
      role: 'athlete',
      onboarding_completed_at: '2026-01-01T00:00:00.000Z',
    })

    await expect(resolvePostAuthDestination('/coach')).resolves.toBe('/coach')
    await expect(resolvePostAuthDestination('https://evil.example')).resolves.toBe('/app')
    await expect(resolvePostAuthDestination(undefined)).resolves.toBe('/app')
  })
})

describe('requireCoachProfile (garde /coach)', () => {
  beforeEach(() => {
    resetAuthBootForTests()
    markAuthBootReady()
    getUserSessionMock.mockReset()
    loadMyProfileCachedMock.mockReset()
    hasEnsuredProfileForUserMock.mockReturnValue(true)
    redirectMock.mockClear()
  })

  afterEach(() => {
    resetAuthBootForTests()
  })

  it('renvoie un visiteur non connecté vers la landing coach (pas le login)', async () => {
    getUserSessionMock.mockReturnValue(null)
    await expect(requireCoachProfile()).rejects.toMatchObject({ to: '/pour-les-coachs' })
  })

  it.each(['athlete', null])('refuse un profil %s', async (role) => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValue(role ? { id: 'u1', role } : null)
    await expect(requireCoachProfile()).rejects.toMatchObject({ isRedirect: true })
  })

  it('échoue fermé si le profil est illisible (réseau)', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(requireCoachProfile()).rejects.toMatchObject({ isRedirect: true })
  })

  it.each(['coach', 'both'])('laisse passer un profil %s', async (role) => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValue({ id: 'u1', role })
    await expect(requireCoachProfile()).resolves.toBeUndefined()
  })
})

describe('requireAdmin', () => {
  beforeEach(() => {
    resetAuthBootForTests()
    markAuthBootReady()
    getUserSessionMock.mockReset()
    loadMyProfileCachedMock.mockReset()
    redirectMock.mockClear()
  })

  afterEach(() => {
    resetAuthBootForTests()
  })

  it('redirige un non connecté vers le login', async () => {
    getUserSessionMock.mockReturnValue(null)
    await expect(requireAdmin()).rejects.toMatchObject({ to: '/auth/login' })
  })

  it('redirige un coach non admin et échoue fermé sur erreur', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValueOnce({ id: 'u1', role: 'coach' })
    await expect(requireAdmin()).rejects.toMatchObject({ to: '/coach' })
    loadMyProfileCachedMock.mockRejectedValueOnce(new Error('500'))
    await expect(requireAdmin()).rejects.toMatchObject({ to: '/coach' })
  })
})

describe('activation coach (?activate=1) et garde /coach/bienvenue', () => {
  beforeEach(() => {
    resetAuthBootForTests()
    markAuthBootReady()
    getUserSessionMock.mockReset()
    loadMyProfileCachedMock.mockReset()
    fetchMyCoachProfileMock.mockReset()
    hasEnsuredProfileForUserMock.mockReturnValue(true)
    redirectMock.mockClear()
  })

  afterEach(() => {
    resetAuthBootForTests()
  })

  it("envoie un athlète avec intention d'activation vers l'onboarding", async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValue({ id: 'u1', role: 'athlete' })
    await expect(requireCoachProfile({ search: { activate: '1' } })).rejects.toMatchObject({
      to: '/coach/bienvenue',
    })
  })

  it('sans intention, un athlète reste renvoyé vers la landing', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValue({ id: 'u1', role: 'athlete' })
    await expect(requireCoachProfile({ search: {} })).rejects.toMatchObject({
      to: '/pour-les-coachs',
    })
  })

  it("un visiteur avec intention va sur la landing", async () => {
    getUserSessionMock.mockReturnValue(null)
    await expect(requireCoachProfile({ search: { activate: 1 } })).rejects.toMatchObject({
      to: '/pour-les-coachs',
    })
  })

  it("un coach avec intention atterrit sur /coach (URL nettoyée)", async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValue({ id: 'u1', role: 'both' })
    await expect(requireCoachProfile({ search: { activate: '1' } })).rejects.toMatchObject({
      to: '/coach',
    })
  })

  it('bienvenue : sans session → login avec retour', async () => {
    getUserSessionMock.mockReturnValue(null)
    await expect(requireCoachWelcome()).rejects.toMatchObject({
      to: '/auth/login',
      search: { returnTo: '/coach/bienvenue' },
    })
  })

  it('bienvenue : athlète autorisé (rôle inchangé avant la fin)', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValue({ id: 'u1', role: 'athlete' })
    await expect(requireCoachWelcome()).resolves.toBeUndefined()
    expect(fetchMyCoachProfileMock).not.toHaveBeenCalled()
  })

  it('bienvenue : coach sans onboarding terminé autorisé', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValue({ id: 'u1', role: 'coach' })
    fetchMyCoachProfileMock.mockResolvedValue({ onboarding_completed_at: null })
    await expect(requireCoachWelcome()).resolves.toBeUndefined()
  })

  it('bienvenue : coach ayant terminé → /coach', async () => {
    getUserSessionMock.mockReturnValue({ user: { id: 'u1' } })
    loadMyProfileCachedMock.mockResolvedValue({ id: 'u1', role: 'both' })
    fetchMyCoachProfileMock.mockResolvedValue({ onboarding_completed_at: '2026-12-17T10:00:00Z' })
    await expect(requireCoachWelcome()).rejects.toMatchObject({ to: '/coach' })
  })
})
