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
    // Rien n'est exposé avant la lecture des Preferences : ce token est peut-être révoqué.
    expect(storage.get()).toBeNull()

    const restored = await storage.hydrateFromNative()
    expect(restored).toBe(false)
    expect(storage.get()?.accessToken).toBe('access')
    expect(preferencesStore.get(DEFAULT_SESSION_KEY)).toContain('refresh')
  })

  const sessionAt = (refreshToken: string, exp: number) => ({
    ...sampleSession,
    refreshToken,
    decodedToken: { exp },
  })

  it('prefers Preferences when localStorage came back with an older refresh token', async () => {
    localStore.set(DEFAULT_SESSION_KEY, JSON.stringify(sessionAt('ancien', 1_000)))
    preferencesStore.set(DEFAULT_SESSION_KEY, JSON.stringify(sessionAt('recent', 2_000)))

    const storage = new RcoachSessionStorage()
    await storage.hydrateFromNative()

    expect(storage.get()?.refreshToken).toBe('recent')
    expect(localStore.get(DEFAULT_SESSION_KEY)).toContain('recent')
  })

  it('keeps localStorage when it is the most recent copy, and repairs Preferences', async () => {
    localStore.set(DEFAULT_SESSION_KEY, JSON.stringify(sessionAt('recent', 2_000)))
    preferencesStore.set(DEFAULT_SESSION_KEY, JSON.stringify(sessionAt('ancien', 1_000)))

    const storage = new RcoachSessionStorage()
    await storage.hydrateFromNative()

    expect(storage.get()?.refreshToken).toBe('recent')
    expect(preferencesStore.get(DEFAULT_SESSION_KEY)).toContain('recent')
  })

  it('does not undo a sign-in or sign-out that happens while Preferences are read', async () => {
    preferencesStore.set(DEFAULT_SESSION_KEY, JSON.stringify(sessionAt('ancien', 1_000)))

    const signedIn = new RcoachSessionStorage()
    const hydratingSignIn = signedIn.hydrateFromNative()
    signedIn.set(sessionAt('nouveau', 500) as never)
    await hydratingSignIn
    expect(signedIn.get()?.refreshToken).toBe('nouveau')

    const signedOut = new RcoachSessionStorage()
    const hydratingSignOut = signedOut.hydrateFromNative()
    signedOut.remove()
    await hydratingSignOut
    expect(signedOut.get()).toBeNull()
  })

  it('web: sees the session renewed or removed by another tab', () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false)
    const storage = new RcoachSessionStorage()
    storage.set(sessionAt('ancien', 1_000) as never)

    localStore.set(DEFAULT_SESSION_KEY, JSON.stringify(sessionAt('recent', 2_000)))
    expect(storage.get()?.refreshToken).toBe('recent')

    localStore.delete(DEFAULT_SESSION_KEY)
    expect(storage.get()).toBeNull()
  })

  it('web: falls back to memory when localStorage rejects writes', () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false)
    const storage = new RcoachSessionStorage()
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    storage.set(sampleSession as never)
    expect(storage.get()?.refreshToken).toBe('refresh')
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
