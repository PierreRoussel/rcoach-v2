import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildEmailVerificationRedirectUrl,
  buildOAuthRedirectUrl,
  resolveEmailRedirectOrigin,
  resolveOAuthRedirectOrigin,
} from '@/lib/auth/pkce-flow'

describe('buildOAuthRedirectUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('returns the verify route on the current origin', () => {
    vi.stubGlobal('window', { location: { origin: 'https://app.example' } })

    expect(buildOAuthRedirectUrl()).toBe('https://app.example/auth/verify')
  })

  it('uses VITE_OAUTH_REDIRECT_ORIGIN when set', () => {
    vi.stubEnv('VITE_OAUTH_REDIRECT_ORIGIN', 'http://localhost:5173/')
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5173' } })

    expect(resolveOAuthRedirectOrigin()).toBe('http://localhost:5173')
    expect(buildOAuthRedirectUrl()).toBe('http://localhost:5173/auth/verify')
  })

  it('prefers the current origin when override differs (PKCE storage)', () => {
    vi.stubEnv('VITE_OAUTH_REDIRECT_ORIGIN', 'http://localhost:5173')
    vi.stubGlobal('window', { location: { origin: 'http://127.0.0.1:5173' } })

    expect(resolveOAuthRedirectOrigin()).toBe('http://127.0.0.1:5173')
    expect(buildOAuthRedirectUrl()).toBe('http://127.0.0.1:5173/auth/verify')
  })
})

describe('buildEmailVerificationRedirectUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('uses VITE_PUBLIC_APP_URL so Capacitor localhost never leaks into emails', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://rcoach.fr/')
    vi.stubGlobal('window', { location: { origin: 'https://localhost' } })

    expect(resolveEmailRedirectOrigin()).toBe('https://rcoach.fr')
    expect(buildEmailVerificationRedirectUrl('signup')).toBe(
      'https://rcoach.fr/auth/verify?flow=signup',
    )
  })

  it('falls back to production when the current origin is not shareable', () => {
    vi.stubGlobal('window', { location: { origin: 'http://127.0.0.1:5173' } })

    expect(buildEmailVerificationRedirectUrl()).toBe(
      'https://rcoach.fr/auth/verify?flow=signup',
    )
  })
})
