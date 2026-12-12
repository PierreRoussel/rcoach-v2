/**
 * Gates route `beforeLoad` until AuthProvider finishes native hydrate + token refresh.
 *
 * Without this, Android cold start races: `/app` calls `ensureUserProfile` with an
 * expired JWT (or before Preferences restore), TanStack shows "Something went wrong!",
 * and a force-quit often lands on login once WebView localStorage is gone.
 */

type BootState = 'pending' | 'ready'

let bootState: BootState = 'pending'
let readyPromise: Promise<void> | null = null
let resolveReady: (() => void) | null = null

function getReadyPromise(): Promise<void> {
  if (!readyPromise) {
    readyPromise = new Promise<void>((resolve) => {
      if (bootState === 'ready') {
        resolve()
        return
      }
      resolveReady = resolve
    })
  }
  return readyPromise
}

export function waitForAuthBoot(): Promise<void> {
  if (bootState === 'ready') {
    return Promise.resolve()
  }
  return getReadyPromise()
}

export function markAuthBootReady(): void {
  if (bootState === 'ready') {
    return
  }
  bootState = 'ready'
  resolveReady?.()
  resolveReady = null
}

/** Vitest only — reset module state between cases. */
export function resetAuthBootForTests(): void {
  bootState = 'pending'
  readyPromise = null
  resolveReady = null
}
