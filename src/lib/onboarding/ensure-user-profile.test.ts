import { describe, expect, it, vi } from 'vitest'

import type { NhostClient } from '@nhost/nhost-js'

import { loadMyProfileCached, profileQueryKey } from '@/lib/auth/guard-profile'
import { ENSURE_USER_PROFILE, type Profile } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { fetchMyProfile } from '@/lib/graphql/profile-request'
import { ensureUserProfile } from '@/lib/onboarding/ensure-user-profile'
import { queryClient } from '@/lib/query-client'

vi.mock('@/lib/graphql/profile-request', () => ({
  fetchMyProfile: vi.fn(),
}))

vi.mock('@/lib/graphql/request', () => ({
  graphqlRequest: vi.fn(),
}))

function mockNhost(accessToken = 'token') {
  return {
    getUserSession: () => ({ accessToken }),
  } as NhostClient
}

describe('ensureUserProfile', () => {
  it('returns profile id after fetchMyProfile succeeds', async () => {
    vi.mocked(fetchMyProfile).mockResolvedValueOnce({
      id: 'user-1',
      display_name: 'Leo',
      avatar_url: null,
      role: 'athlete',
      unit_system: 'kg',
      rpe_enabled: false,
      exercise_locale: 'fr',
      friend_code: 'RCOACH-ABC',
      onboarding_completed_at: null,
      created_at: '2026-01-01T00:00:00.000Z',
    })

    const id = await ensureUserProfile(mockNhost(), 'user-1')

    expect(id).toBe('user-1')
    expect(graphqlRequest).not.toHaveBeenCalled()
  })

  it('inscrit le profil lu dans le cache : le garde d’onboarding ne refait pas GetMyProfile', async () => {
    queryClient.clear()
    vi.mocked(fetchMyProfile).mockReset()
    const profile = {
      id: 'user-5',
      display_name: 'Lea',
      avatar_url: null,
      role: 'athlete',
      unit_system: 'kg',
      rpe_enabled: false,
      exercise_locale: 'fr',
      friend_code: 'RCOACH-DEF',
      onboarding_completed_at: '2026-01-02T00:00:00.000Z',
      created_at: '2026-01-01T00:00:00.000Z',
    } as Profile
    vi.mocked(fetchMyProfile).mockResolvedValueOnce(profile)

    await ensureUserProfile(mockNhost(), 'user-5')

    expect(queryClient.getQueryData(profileQueryKey('user-5'))).toEqual(profile)
    await expect(loadMyProfileCached(mockNhost(), 'user-5')).resolves.toEqual(profile)
    expect(fetchMyProfile).toHaveBeenCalledTimes(1)
  })

  it('ne met pas en cache un profil absent (création en cours)', async () => {
    queryClient.clear()
    vi.mocked(fetchMyProfile).mockReset()
    vi.mocked(fetchMyProfile).mockResolvedValueOnce(null)
    vi.mocked(graphqlRequest).mockResolvedValueOnce({ ensure_user_profile: { id: 'user-6' } })

    await ensureUserProfile(mockNhost(), 'user-6')

    expect(queryClient.getQueryData(profileQueryKey('user-6'))).toBeUndefined()
  })

  it('calls ensure_user_profile on the first miss', async () => {
    vi.mocked(fetchMyProfile).mockResolvedValueOnce(null)
    vi.mocked(graphqlRequest).mockResolvedValueOnce({
      ensure_user_profile: { id: 'user-2' },
    })

    const id = await ensureUserProfile(mockNhost(), 'user-2')

    expect(id).toBe('user-2')
    expect(graphqlRequest).toHaveBeenCalledWith(expect.anything(), ENSURE_USER_PROFILE)
  })

  it('throws when the session has no access token', async () => {
    await expect(
      ensureUserProfile({ getUserSession: () => null } as NhostClient, 'user-4'),
    ).rejects.toThrow('Session expirée')
  }, 10_000)

  it('throws when profile stays missing and rpc is unavailable', async () => {
    vi.mocked(fetchMyProfile).mockResolvedValue(null)
    vi.mocked(graphqlRequest).mockRejectedValue(
      new Error("field 'ensure_user_profile' not found in type: 'query_root'"),
    )

    await expect(ensureUserProfile(mockNhost(), 'user-3')).rejects.toThrow(
      'provisionnement est indisponible',
    )
  }, 10_000)
})
