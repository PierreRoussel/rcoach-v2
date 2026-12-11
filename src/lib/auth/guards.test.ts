import { afterEach, describe, expect, it, vi } from 'vitest'

const {
  loadMyProfileCachedMock,
  getUserSessionMock,
  redirectMock,
} = vi.hoisted(() => ({
  loadMyProfileCachedMock: vi.fn(),
  getUserSessionMock: vi.fn(),
  redirectMock: vi.fn((input: { to: string }) => {
    const error = Object.assign(new Error('REDIRECT'), {
      isRedirect: true,
      to: input.to,
    })
    throw error
  }),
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
  hasEnsuredProfileForUser: vi.fn(() => true),
  loadMyProfileCached: loadMyProfileCachedMock,
  markProfileEnsuredForUser: vi.fn(),
}))

vi.mock('@/lib/onboarding/ensure-user-profile', () => ({
  ensureUserProfile: vi.fn(),
}))

vi.mock('@/lib/auth/auth-user-locale', () => ({
  bootstrapAuthUserLocaleIfNeeded: vi.fn(),
}))

import {
  isAppOnboardingComplete,
  requireAppOnboardingComplete,
  resolveDefaultAuthenticatedPath,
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
