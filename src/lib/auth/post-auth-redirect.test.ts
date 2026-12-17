import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  COACH_COCKPIT_RETURN_TO,
  PENDING_RETURN_TO_KEY,
  authEntrySearch,
  defaultPathForProfile,
  isAllowedPostAuthReturnPath,
  rememberPendingReturnTo,
  resolveAuthEntryReturnTo,
  resolveSafePostAuthReturnPath,
  takePendingReturnTo,
} from './post-auth-redirect'

describe('post-auth-redirect', () => {
  it('allows coach cockpit and nested coach routes', () => {
    expect(isAllowedPostAuthReturnPath(COACH_COCKPIT_RETURN_TO)).toBe(true)
    expect(isAllowedPostAuthReturnPath('/coach/programs')).toBe(true)
    expect(isAllowedPostAuthReturnPath('/coach/clients?tab=pending')).toBe(true)
  })

  it('allows app and oauth agent paths used elsewhere', () => {
    expect(isAllowedPostAuthReturnPath('/app')).toBe(true)
    expect(isAllowedPostAuthReturnPath('/app/diet')).toBe(true)
    expect(isAllowedPostAuthReturnPath('/oauth/agent/authorize?client_id=x')).toBe(true)
  })

  it('rejects open redirects and external URLs', () => {
    expect(isAllowedPostAuthReturnPath('//evil.example')).toBe(false)
    expect(isAllowedPostAuthReturnPath('https://evil.example')).toBe(false)
    expect(isAllowedPostAuthReturnPath('/\\evil.example')).toBe(false)
    expect(isAllowedPostAuthReturnPath('/marketing')).toBe(false)
    expect(isAllowedPostAuthReturnPath('/coaching')).toBe(false)
  })

  it('resolves safe return path or fallback', () => {
    expect(resolveSafePostAuthReturnPath('/coach', '/app')).toBe('/coach')
    expect(resolveSafePostAuthReturnPath('//evil', '/app')).toBe('/app')
    expect(resolveSafePostAuthReturnPath(undefined, '/app/onboarding')).toBe('/app/onboarding')
  })
})

describe('resolveAuthEntryReturnTo', () => {
  it('maps the coach landing to the coach ERP', () => {
    expect(resolveAuthEntryReturnTo('/pour-les-coachs')).toBe('/coach?activate=1')
    expect(resolveAuthEntryReturnTo('/pour-les-coachs?ref=ads#tarifs')).toBe('/coach?activate=1')
    expect(authEntrySearch('/pour-les-coachs')).toEqual({ returnTo: '/coach?activate=1' })
  })

  it('maps product landings to their app section', () => {
    expect(resolveAuthEntryReturnTo('/modeles-seance/push-pull')).toBe('/app/sessions')
    expect(resolveAuthEntryReturnTo('/application-nutrition')).toBe('/app/diet')
    expect(resolveAuthEntryReturnTo('/application-musculation')).toBe('/app/workouts')
  })

  it('returns protected app URLs as-is', () => {
    expect(resolveAuthEntryReturnTo('/app/diet?date=2026-12-15')).toBe('/app/diet?date=2026-12-15')
    expect(resolveAuthEntryReturnTo('/coach/programs')).toBe('/coach/programs')
  })

  it('leaves generic pages to the default destination', () => {
    expect(resolveAuthEntryReturnTo('/')).toBeUndefined()
    expect(resolveAuthEntryReturnTo('/tarifs')).toBeUndefined()
    expect(resolveAuthEntryReturnTo('/pour-les-coachs-bis')).toBeUndefined()
    expect(authEntrySearch('/blog')).toEqual({})
  })
})

describe('defaultPathForProfile', () => {
  it('routes by role and onboarding state', () => {
    expect(defaultPathForProfile(null)).toBe('/app/onboarding')
    expect(defaultPathForProfile({ role: 'coach', onboarding_completed_at: null })).toBe('/coach')
    expect(defaultPathForProfile({ role: 'both', onboarding_completed_at: null })).toBe(
      '/app/onboarding',
    )
    expect(defaultPathForProfile({ role: 'athlete', onboarding_completed_at: '2026-01-01' })).toBe(
      '/app',
    )
  })
})

function memoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => void store.delete(key),
    setItem: (key, value) => void store.set(key, String(value)),
  }
}

describe('pending returnTo (Google OAuth round-trip)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is read once', () => {
    rememberPendingReturnTo('/coach', 1_000)
    expect(takePendingReturnTo(2_000)).toBe('/coach')
    expect(takePendingReturnTo(2_000)).toBeUndefined()
  })

  it('expires after 30 minutes', () => {
    rememberPendingReturnTo('/coach', 0)
    expect(takePendingReturnTo(31 * 60_000)).toBeUndefined()
  })

  it('never stores or restores unsafe destinations', () => {
    rememberPendingReturnTo('/coach', 0)
    rememberPendingReturnTo('https://evil.example', 0)
    expect(localStorage.getItem(PENDING_RETURN_TO_KEY)).toBeNull()

    localStorage.setItem(PENDING_RETURN_TO_KEY, JSON.stringify({ returnTo: '//evil', at: 0 }))
    expect(takePendingReturnTo(1)).toBeUndefined()
  })
})
