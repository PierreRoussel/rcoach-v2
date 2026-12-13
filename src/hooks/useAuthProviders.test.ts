import { describe, expect, it } from 'vitest'

import { isGoogleOnlyAccount, isSocialOnlyAccount } from '@/hooks/useAuthProviders'

describe('isSocialOnlyAccount', () => {
  it('returns true when Google is the only linked provider', () => {
    expect(isGoogleOnlyAccount(['google'])).toBe(true)
    expect(isSocialOnlyAccount(['google'])).toBe(true)
  })

  it('returns true for Apple-only accounts', () => {
    expect(isSocialOnlyAccount(['apple'])).toBe(true)
    expect(isSocialOnlyAccount(['google', 'apple'])).toBe(true)
  })

  it('returns false for mixed or email-only accounts', () => {
    expect(isGoogleOnlyAccount(['google', 'email'])).toBe(false)
    expect(isSocialOnlyAccount(['apple', 'email'])).toBe(false)
    expect(isGoogleOnlyAccount(['email'])).toBe(false)
    expect(isGoogleOnlyAccount(undefined)).toBe(false)
  })
})
