import { afterEach, describe, expect, it, vi } from 'vitest'

import { readRefreshTokenFromUrl, scrubSensitiveAuthParamsFromUrl } from './email-link-session'

describe('readRefreshTokenFromUrl', () => {
  it('prefers the query param', () => {
    expect(readRefreshTokenFromUrl('from-query', '#refreshToken=from-hash')).toBe('from-query')
  })

  it('falls back to the hash (legacy Nhost)', () => {
    expect(readRefreshTokenFromUrl(undefined, '#refreshToken=from-hash')).toBe('from-hash')
  })

  it('returns null when absent', () => {
    expect(readRefreshTokenFromUrl(undefined, '')).toBeNull()
  })
})

describe('scrubSensitiveAuthParamsFromUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('removes refreshToken, code and hash', () => {
    const replaceState = vi.fn()
    vi.stubGlobal('window', {
      location: {
        href: 'https://rcoach.fr/auth/verify?flow=signup&refreshToken=secret&code=abc#refreshToken=legacy',
      },
      history: { state: null, replaceState },
    })

    scrubSensitiveAuthParamsFromUrl()

    expect(replaceState).toHaveBeenCalledWith(
      null,
      '',
      '/auth/verify?flow=signup',
    )
  })
})
