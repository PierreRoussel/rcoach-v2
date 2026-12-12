import { describe, expect, it } from 'vitest'

import { isAuthSessionFailure } from '@/lib/auth/session-failure'

describe('isAuthSessionFailure', () => {
  it('detects expired session / JWT style errors', () => {
    expect(isAuthSessionFailure(new Error('Session expirée. Reconnectez-vous.'))).toBe(
      true,
    )
    expect(isAuthSessionFailure(new Error('JWTExpired: Could not verify JWT'))).toBe(
      true,
    )
    expect(isAuthSessionFailure(new Error('invalid-refresh-token'))).toBe(true)
  })

  it('ignores unrelated errors', () => {
    expect(isAuthSessionFailure(new Error('Profil introuvable'))).toBe(false)
    expect(isAuthSessionFailure(new Error('network timeout'))).toBe(false)
  })
})
