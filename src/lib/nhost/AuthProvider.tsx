import { Capacitor } from '@capacitor/core'
import { createClient, type NhostClient } from '@nhost/nhost-js'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import type { StoredSession } from '@nhost/nhost-js/session'

import { markAuthBootReady } from '@/lib/auth/auth-boot'
import { nhostSessionStorage } from '@/lib/auth/native-session-storage'
import { subscribeCrossTabSessionSync } from '@/lib/auth/session-cross-tab-sync'

const subdomain = import.meta.env.VITE_NHOST_SUBDOMAIN
const region = import.meta.env.VITE_NHOST_REGION

if (!subdomain || !region) {
  console.warn(
    'Missing VITE_NHOST_SUBDOMAIN or VITE_NHOST_REGION. Copy .env.example to .env.local.',
  )
}

export const nhost = createClient({
  subdomain: subdomain ?? 'local',
  region: region ?? 'local',
  storage: nhostSessionStorage,
})

type AuthContextValue = {
  nhost: NhostClient
  user: StoredSession['user'] | null
  session: StoredSession | null
  isAuthenticated: boolean
  isLoading: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

function applySessionState(
  nextSession: StoredSession | null,
  setUser: (user: StoredSession['user'] | null) => void,
  setSession: (session: StoredSession | null) => void,
  setIsAuthenticated: (value: boolean) => void,
) {
  setUser(nextSession?.user ?? null)
  setSession(nextSession)
  setIsAuthenticated(Boolean(nextSession))
}

async function subscribeNativeSessionRefresh(
  client: NhostClient,
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) {
    return () => {}
  }

  try {
    const { App } = await import('@capacitor/app')
    const handle = await App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        return
      }
      void client.refreshSession()
    })
    return () => {
      void handle.remove()
    }
  } catch {
    return () => {}
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StoredSession['user'] | null>(null)
  const [session, setSession] = useState<StoredSession | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const value = useMemo(
    () => ({
      nhost,
      user,
      session,
      isAuthenticated,
      isLoading,
    }),
    [user, session, isAuthenticated, isLoading],
  )

  useEffect(() => {
    let cancelled = false
    let unsubscribeNativeRefresh: (() => void) | undefined

    const unsubscribeSession = nhost.sessionStorage.onChange((nextSession) => {
      applySessionState(nextSession, setUser, setSession, setIsAuthenticated)
    })
    const unsubscribeCrossTab = subscribeCrossTabSessionSync(nhost)

    const boot = async () => {
      try {
        await nhostSessionStorage.hydrateFromNative()
        if (cancelled) {
          return
        }

        // Re-apply through Nhost SessionStorage so decodedToken is computed and
        // onChange subscribers fire (hydrate writes the backend memory only).
        const hydrated = nhostSessionStorage.get()
        if (hydrated?.accessToken && hydrated.refreshToken) {
          nhost.sessionStorage.set(hydrated)
        }

        let currentSession = nhost.getUserSession()
        applySessionState(currentSession, setUser, setSession, setIsAuthenticated)

        if (currentSession) {
          const refreshed = await nhost.refreshSession()
          if (cancelled) {
            return
          }
          currentSession = refreshed ?? nhost.getUserSession()
          applySessionState(
            currentSession,
            setUser,
            setSession,
            setIsAuthenticated,
          )
        }
      } catch (error) {
        console.warn('Auth boot failed', error)
      } finally {
        if (!cancelled) {
          setIsLoading(false)
          // Unblock route guards only after hydrate + refresh attempt.
          markAuthBootReady()
        }
      }

      if (cancelled) {
        return
      }

      const removeNativeRefresh = await subscribeNativeSessionRefresh(nhost)
      if (cancelled) {
        removeNativeRefresh()
        return
      }
      unsubscribeNativeRefresh = removeNativeRefresh
    }

    void boot()

    return () => {
      cancelled = true
      unsubscribeSession()
      unsubscribeCrossTab()
      unsubscribeNativeRefresh?.()
    }
  }, [])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
