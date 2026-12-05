import { describe, expect, it } from 'vitest'

import { assertCalorieTarget, assertDeadlineIso, BoundsError } from './bounds'
import { mintUserJwt } from './jwt'
import { consumeRateLimit, resetRateLimitForTests } from './rate-limit'
import {
  AGENT_SCOPES,
  DEFAULT_PAT_SCOPES,
  isWriteScope,
} from './scopes'
import { generatePatSecret, hashToken } from './token-crypto'

describe('agent scopes defaults', () => {
  it('defaults to read-only', () => {
    expect(DEFAULT_PAT_SCOPES.every((scope) => !isWriteScope(scope))).toBe(true)
    expect(AGENT_SCOPES.some(isWriteScope)).toBe(true)
  })
})

describe('agent bounds', () => {
  it('rejects kcal out of range', () => {
    expect(() => assertCalorieTarget(500)).toThrow(BoundsError)
    expect(assertCalorieTarget(2000)).toBe(2000)
  })

  it('rejects past deadlines', () => {
    const now = new Date('2026-03-05T12:00:00.000Z')
    expect(() => assertDeadlineIso('2026-03-01T00:00:00.000Z', now)).toThrow(
      BoundsError,
    )
    expect(assertDeadlineIso('2026-03-05T00:00:00.000Z', now)).toContain(
      '2026-03-05',
    )
  })
})

describe('agent token crypto + jwt', () => {
  it('hashes pat deterministically', () => {
    const generated = generatePatSecret()
    expect(generated.plaintext.startsWith('rca_')).toBe(true)
    expect(hashToken(generated.plaintext)).toBe(generated.tokenHash)
  })

  it('mints hs256 user jwt', () => {
    const token = mintUserJwt('11111111-1111-1111-1111-111111111111', {
      secretKey: 'test-secret-key-for-hs256-unit',
      ttlSeconds: 60,
    })
    const [, payload] = token.split('.')
    const json = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as {
      sub: string
      'https://hasura.io/jwt/claims': Record<string, string>
    }
    expect(json.sub).toBe('11111111-1111-1111-1111-111111111111')
    expect(json['https://hasura.io/jwt/claims']['x-hasura-default-role']).toBe(
      'user',
    )
  })
})

describe('agent rate limit', () => {
  it('blocks after limit', () => {
    resetRateLimitForTests()
    const key = 'pat:test'
    expect(consumeRateLimit(key, { limit: 2, windowMs: 60_000 }).ok).toBe(true)
    expect(consumeRateLimit(key, { limit: 2, windowMs: 60_000 }).ok).toBe(true)
    expect(consumeRateLimit(key, { limit: 2, windowMs: 60_000 }).ok).toBe(false)
  })
})
