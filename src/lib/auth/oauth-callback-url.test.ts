import { describe, expect, it } from 'vitest'

import { parseOAuthCallbackUrl } from './oauth-callback-url'

describe('parseOAuthCallbackUrl', () => {
  it('parses https localhost OAuth callbacks', () => {
    expect(
      parseOAuthCallbackUrl('https://localhost/auth/verify?code=tok123'),
    ).toEqual({
      code: 'tok123',
      refreshToken: undefined,
      flow: undefined,
      error: undefined,
      errorDescription: undefined,
    })
  })

  it('parses App Link / email verify URLs with refreshToken', () => {
    expect(
      parseOAuthCallbackUrl(
        'https://rcoach.fr/auth/verify?refreshToken=rt-1&flow=signup',
      ),
    ).toEqual({
      code: undefined,
      refreshToken: 'rt-1',
      flow: 'signup',
      error: undefined,
      errorDescription: undefined,
    })
  })

  it('parses custom-scheme verify deep links', () => {
    expect(
      parseOAuthCallbackUrl(
        'com.rcoach.app://auth/verify?code=xyz&flow=reset',
      ),
    ).toEqual({
      code: 'xyz',
      refreshToken: undefined,
      flow: 'reset',
      error: undefined,
      errorDescription: undefined,
    })
  })

  it('returns null for unrelated paths', () => {
    expect(parseOAuthCallbackUrl('https://rcoach.fr/app')).toBeNull()
  })
})
