import { Capacitor } from '@capacitor/core'
import {
  DEFAULT_SESSION_KEY,
  type SessionStorageBackend,
  type StoredSession,
} from '@nhost/nhost-js/session'

/**
 * Nhost's SessionStorageBackend API is synchronous, but Android may reclaim
 * WebView localStorage. Mirror the session into Capacitor Preferences
 * (SharedPreferences) and restore it on cold start when localStorage is empty.
 *
 * @see https://capacitorjs.com/docs/apis/preferences
 */
function readLocalSession(storageKey: string): StoredSession | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const raw = window.localStorage.getItem(storageKey)
    return raw ? (JSON.parse(raw) as StoredSession) : null
  } catch {
    try {
      window.localStorage.removeItem(storageKey)
    } catch {
      // Ignore cleanup errors.
    }
    return null
  }
}

function writeLocalSession(storageKey: string, value: StoredSession): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value))
  } catch {
    // Continue with native mirror if browser storage is blocked.
  }
}

function clearLocalSession(storageKey: string): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.removeItem(storageKey)
  } catch {
    // Ignore cleanup errors.
  }
}

async function readNativeSession(storageKey: string): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) {
    return null
  }

  try {
    const { Preferences } = await import('@capacitor/preferences')
    const stored = await Preferences.get({ key: storageKey })
    return stored.value
  } catch {
    return null
  }
}

async function writeNativeSession(
  storageKey: string,
  value: string,
): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return
  }

  try {
    const { Preferences } = await import('@capacitor/preferences')
    await Preferences.set({ key: storageKey, value })
  } catch {
    // Native persistence is best-effort.
  }
}

async function clearNativeSession(storageKey: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return
  }

  try {
    const { Preferences } = await import('@capacitor/preferences')
    await Preferences.remove({ key: storageKey })
  } catch {
    // Ignore cleanup errors.
  }
}

export class RcoachSessionStorage implements SessionStorageBackend {
  private memory: StoredSession | null
  private readonly storageKey: string

  constructor(options?: { storageKey?: string }) {
    this.storageKey = options?.storageKey ?? DEFAULT_SESSION_KEY
    this.memory = readLocalSession(this.storageKey)
  }

  get(): StoredSession | null {
    return this.memory
  }

  set(value: StoredSession): void {
    this.memory = value
    writeLocalSession(this.storageKey, value)
    void writeNativeSession(this.storageKey, JSON.stringify(value))
  }

  remove(): void {
    this.memory = null
    clearLocalSession(this.storageKey)
    void clearNativeSession(this.storageKey)
  }

  /**
   * Restores a session wiped from WebView localStorage, and migrates an
   * existing localStorage session into Preferences for future launches.
   * @returns true when memory was restored from native storage
   */
  async hydrateFromNative(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      return false
    }

    const nativeRaw = await readNativeSession(this.storageKey)
    if (nativeRaw) {
      try {
        const nativeSession = JSON.parse(nativeRaw) as StoredSession
        if (!nativeSession?.accessToken || !nativeSession?.refreshToken) {
          await clearNativeSession(this.storageKey)
          return false
        }

        if (!this.memory?.accessToken) {
          this.memory = nativeSession
          writeLocalSession(this.storageKey, nativeSession)
          return true
        }

        return false
      } catch {
        await clearNativeSession(this.storageKey)
        return false
      }
    }

    // First launch after this change: seed Preferences from localStorage.
    if (this.memory) {
      await writeNativeSession(this.storageKey, JSON.stringify(this.memory))
    }

    return false
  }
}

export const nhostSessionStorage = new RcoachSessionStorage()
