import { beforeEach, describe, expect, it, vi } from 'vitest'

const preferencesStore = new Map<string, string>()
const localStore = new Map<string, string>()

function createLocalStorageMock(): Storage {
  return {
    get length() {
      return localStore.size
    },
    clear: () => {
      localStore.clear()
    },
    getItem: (key: string) => localStore.get(key) ?? null,
    key: (index: number) => [...localStore.keys()][index] ?? null,
    removeItem: (key: string) => {
      localStore.delete(key)
    },
    setItem: (key: string, value: string) => {
      localStore.set(key, value)
    },
  }
}

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(() => true),
  },
}))

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({
      value: preferencesStore.get(key) ?? null,
    })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      preferencesStore.set(key, value)
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      preferencesStore.delete(key)
    }),
  },
}))

import { Capacitor } from '@capacitor/core'
import { DEFAULT_SESSION_KEY } from '@nhost/nhost-js/session'

import { RcoachSessionStorage } from '@/lib/auth/native-session-storage'

const sampleSession = {
  accessToken: 'access',
  accessTokenExpiresIn: 900,
  refreshToken: 'refresh',
  refreshTokenId: 'refresh-id',
  user: {
    id: 'user-1',
    displayName: 'Test',
    email: 'test@example.com',
  },
  decodedToken: { exp: Date.now() + 60_000 },
}

describe('RcoachSessionStorage', () => {
  beforeEach(() => {
    preferencesStore.clear()
    localStore.clear()
    const localStorageMock = createLocalStorageMock()
    vi.stubGlobal('localStorage', localStorageMock)
    vi.stubGlobal('window', { localStorage: localStorageMock })
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
  })

  it('mirrors set/remove into Capacitor Preferences', async () => {
    const storage = new RcoachSessionStorage()

    storage.set(sampleSession as never)
    await vi.waitFor(() => {
      expect(preferencesStore.get(DEFAULT_SESSION_KEY)).toContain('refresh')
    })

    expect(JSON.parse(localStorage.getItem(DEFAULT_SESSION_KEY) ?? '{}')).toMatchObject(
      {
        accessToken: 'access',
        refreshToken: 'refresh',
      },
    )

    storage.remove()
    await vi.waitFor(() => {
      expect(preferencesStore.has(DEFAULT_SESSION_KEY)).toBe(false)
    })
    expect(localStorage.getItem(DEFAULT_SESSION_KEY)).toBeNull()
    expect(storage.get()).toBeNull()
  })

  it('restores a session from Preferences when localStorage was cleared', async () => {
    preferencesStore.set(DEFAULT_SESSION_KEY, JSON.stringify(sampleSession))
    localStore.clear()

    const storage = new RcoachSessionStorage()
    expect(storage.get()).toBeNull()

    const restored = await storage.hydrateFromNative()
    expect(restored).toBe(true)
    expect(storage.get()?.refreshToken).toBe('refresh')
    expect(localStorage.getItem(DEFAULT_SESSION_KEY)).toContain('refresh')
  })

  it('migrates an existing localStorage session into Preferences', async () => {
    localStorage.setItem(DEFAULT_SESSION_KEY, JSON.stringify(sampleSession))

    const storage = new RcoachSessionStorage()
    expect(storage.get()?.accessToken).toBe('access')

    const restored = await storage.hydrateFromNative()
    expect(restored).toBe(false)
    expect(preferencesStore.get(DEFAULT_SESSION_KEY)).toContain('refresh')
  })

  it('skips native hydrate on web', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false)
    preferencesStore.set(DEFAULT_SESSION_KEY, JSON.stringify(sampleSession))

    const storage = new RcoachSessionStorage()
    const restored = await storage.hydrateFromNative()
    expect(restored).toBe(false)
    expect(storage.get()).toBeNull()
  })
})
