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

  it('keeps Vite local origin in DEV so PKCE verifier matches the email link', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://rcoach.fr')
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5173' } })

    expect(resolveEmailRedirectOrigin()).toBe('http://localhost:5173')
    expect(buildEmailVerificationRedirectUrl('signup')).toBe(
      'http://localhost:5173/auth/verify?flow=signup',
    )
  })

  it('keeps 127.0.0.1 Vite origin in DEV (separate storage from localhost)', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://rcoach.fr')
    vi.stubGlobal('window', { location: { origin: 'http://127.0.0.1:5173' } })

    expect(buildEmailVerificationRedirectUrl()).toBe(
      'http://127.0.0.1:5173/auth/verify?flow=signup',
    )
  })

  it('carries a safe returnTo so the email link lands on the intended space', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://rcoach.fr')
    vi.stubGlobal('window', { location: { origin: 'https://localhost' } })

    expect(buildEmailVerificationRedirectUrl('signup', '/coach')).toBe(
      'https://rcoach.fr/auth/verify?flow=signup&returnTo=%2Fcoach',
    )
    expect(buildEmailVerificationRedirectUrl('signup', 'https://evil.example')).toBe(
      'https://rcoach.fr/auth/verify?flow=signup',
    )
  })
})
