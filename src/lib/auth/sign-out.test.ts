import { beforeEach, describe, expect, it, vi } from 'vitest'

const tables = vi.hoisted(() => {
  const make = () => ({ clear: vi.fn(async () => undefined) })
  return {
    activeDraft: { ...make(), delete: vi.fn(async () => undefined), put: vi.fn(), get: vi.fn() },
    importDrafts: make(),
    nutritionDayCache: make(),
    foodsCache: make(),
    syncQueue: {
      ...make(),
      filter: vi.fn(() => ({ delete: vi.fn(async () => 1) })),
    },
  }
})

vi.mock('@/lib/db/dexie', () => ({ db: tables }))
vi.mock('@/lib/workout/rest-timer-audio', () => ({
  playRestCompleteBeep: vi.fn(),
  warmUpRestTimerAudio: vi.fn(),
}))
vi.mock('@/lib/workout/timer-haptics', () => ({ notifyRestComplete: vi.fn() }))
vi.mock('@/lib/workout/emom-timer-feedback', () => ({ handleEmomTickEvents: vi.fn() }))

import { clearLocalUserData, signOutAndClearLocalData } from '@/lib/auth/sign-out'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

function makeNhost(options: { refreshTokenId?: string; signOutFails?: boolean } = {}) {
  return {
    getUserSession: vi.fn(() =>
      options.refreshTokenId ? { refreshTokenId: options.refreshTokenId } : null,
    ),
    auth: {
      signOut: vi.fn(async () => {
        if (options.signOutFails) throw new TypeError('Failed to fetch')
        return {}
      }),
    },
    sessionStorage: { remove: vi.fn() },
  }
}

describe('signOutAndClearLocalData', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useActiveWorkoutStore.setState({
      title: 'Séance de A',
      startedAt: '2026-12-16T08:00:00.000Z',
      coachProgramId: 'prog-coach-A',
      exercises: [],
    })
  })

  it('révoque le refresh token et efface toutes les données locales du compte', async () => {
    const nhost = makeNhost({ refreshTokenId: 'rt' })
    const queryClient = { clear: vi.fn() }
    const storage = { clear: vi.fn() }

    await signOutAndClearLocalData({ nhost: nhost as never, queryClient, storage })

    expect(nhost.auth.signOut).toHaveBeenCalledWith({ refreshToken: 'rt' })
    expect(nhost.sessionStorage.remove).toHaveBeenCalled()
    expect(useActiveWorkoutStore.getState().startedAt).toBeNull()
    expect(useActiveWorkoutStore.getState().coachProgramId).toBeNull()
    expect(tables.activeDraft.delete).toHaveBeenCalledWith('current')
    expect(tables.activeDraft.clear).not.toHaveBeenCalled()
    expect(tables.importDrafts.clear).toHaveBeenCalled()
    expect(tables.nutritionDayCache.clear).toHaveBeenCalled()
    expect(tables.foodsCache.clear).toHaveBeenCalled()
    expect(queryClient.clear).toHaveBeenCalled()
    expect(storage.clear).toHaveBeenCalled()
  })

  it('conserve la file de synchro (séance hors ligne non perdue)', async () => {
    await signOutAndClearLocalData({
      nhost: makeNhost({ refreshTokenId: 'rt' }) as never,
      queryClient: { clear: vi.fn() },
      storage: null,
    })
    expect(tables.syncQueue.clear).not.toHaveBeenCalled()
  })

  it('hors ligne : la déconnexion locale a lieu même si /signout échoue', async () => {
    const nhost = makeNhost({ refreshTokenId: 'rt', signOutFails: true })
    const queryClient = { clear: vi.fn() }
    await expect(
      signOutAndClearLocalData({ nhost: nhost as never, queryClient, storage: null }),
    ).resolves.toBeUndefined()
    expect(nhost.sessionStorage.remove).toHaveBeenCalled()
    expect(queryClient.clear).toHaveBeenCalled()
  })

  it('sans session (token expiré) : nettoie sans appeler /signout', async () => {
    const nhost = makeNhost()
    await signOutAndClearLocalData({
      nhost: nhost as never,
      queryClient: { clear: vi.fn() },
      storage: null,
    })
    expect(nhost.auth.signOut).not.toHaveBeenCalled()
    expect(tables.activeDraft.delete).toHaveBeenCalledWith('current')
    expect(tables.activeDraft.clear).not.toHaveBeenCalled()
  })
})

describe('suppression de compte', () => {
  it('jette les mutations hors ligne du seul utilisateur supprimé', async () => {
    const nhost = makeNhost({ refreshTokenId: 'rt' })
    nhost.getUserSession.mockReturnValue({ refreshTokenId: 'rt', user: { id: 'u1' } } as never)
    await signOutAndClearLocalData({
      nhost: nhost as never,
      queryClient: { clear: vi.fn() },
      storage: null,
      discardPendingSync: true,
    })
    const predicate = (tables.syncQueue.filter.mock.calls[0] as unknown[])[0] as (item: {
      userId?: string
    }) => boolean
    expect(predicate({ userId: 'u1' })).toBe(true)
    expect(predicate({ userId: 'u2' })).toBe(false)
    expect(tables.syncQueue.clear).not.toHaveBeenCalled()
  })
})

describe('clearLocalUserData', () => {
  it('tolère une table IndexedDB indisponible et un storage qui lève', async () => {
    tables.foodsCache.clear.mockRejectedValueOnce(new Error('InvalidStateError'))
    const queryClient = { clear: vi.fn() }
    await expect(
      clearLocalUserData({
        queryClient,
        storage: {
          clear: () => {
            throw new Error('SecurityError')
          },
        },
      }),
    ).resolves.toBeUndefined()
    expect(queryClient.clear).toHaveBeenCalled()
  })
})
