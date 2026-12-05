import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'

import { readUserIdFromAccessToken } from './auth.ts'

const SECRET_KEY = 'test-billing-jwt-secret'

function base64url(input: object | string): string {
  const raw = typeof input === 'string' ? input : JSON.stringify(input)
  return Buffer.from(raw, 'utf8').toString('base64url')
}

function mintToken(payload: Record<string, unknown>, secret = SECRET_KEY): string {
  const header = { alg: 'HS256', typ: 'JWT' }
  const unsigned = `${base64url(header)}.${base64url(payload)}`
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url')
  return `${unsigned}.${signature}`
}

describe('readUserIdFromAccessToken', () => {
  const previous = process.env.NHOST_JWT_SECRET

  afterEach(() => {
    if (previous === undefined) {
      delete process.env.NHOST_JWT_SECRET
    } else {
      process.env.NHOST_JWT_SECRET = previous
    }
  })

  it('returns user id for a valid signed JWT', async () => {
    process.env.NHOST_JWT_SECRET = JSON.stringify({ type: 'HS256', key: SECRET_KEY })
    const token = mintToken({
      sub: 'user-1',
      exp: Math.floor(Date.now() / 1000) + 60,
      'https://hasura.io/jwt/claims': {
        'x-hasura-user-id': 'user-1',
      },
    })

    await expect(readUserIdFromAccessToken(token)).resolves.toBe('user-1')
  })

  it('rejects forged or expired tokens', async () => {
    process.env.NHOST_JWT_SECRET = JSON.stringify({ type: 'HS256', key: SECRET_KEY })
    const forged = mintToken(
      {
        sub: 'attacker',
        exp: Math.floor(Date.now() / 1000) + 60,
        'https://hasura.io/jwt/claims': { 'x-hasura-user-id': 'attacker' },
      },
      'wrong-secret',
    )
    const expired = mintToken({
      sub: 'user-1',
      exp: Math.floor(Date.now() / 1000) - 10,
      'https://hasura.io/jwt/claims': { 'x-hasura-user-id': 'user-1' },
    })

    await expect(readUserIdFromAccessToken(forged)).resolves.toBeNull()
    await expect(readUserIdFromAccessToken(expired)).resolves.toBeNull()
  })
})
