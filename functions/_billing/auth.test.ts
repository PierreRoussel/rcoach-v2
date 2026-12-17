import { createHmac, generateKeyPairSync, sign } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { readUserIdFromAccessToken, unwrapHs256SecretKey } from './auth.ts'

const SECRET_KEY = 'test-billing-jwt-secret'

function base64url(input: object | string | Buffer): string {
  const buf =
    typeof input === 'string'
      ? Buffer.from(input, 'utf8')
      : Buffer.isBuffer(input)
        ? input
        : Buffer.from(JSON.stringify(input), 'utf8')
  return buf.toString('base64url')
}

function mintHs256(payload: Record<string, unknown>, secret = SECRET_KEY): string {
  const header = { alg: 'HS256', typ: 'JWT' }
  const unsigned = `${base64url(header)}.${base64url(payload)}`
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url')
  return `${unsigned}.${signature}`
}

describe('readUserIdFromAccessToken', () => {
  const previous = process.env.NHOST_JWT_SECRET
  const previousSubdomain = process.env.NHOST_SUBDOMAIN
  const previousRegion = process.env.NHOST_REGION

  afterEach(() => {
    if (previous === undefined) {
      delete process.env.NHOST_JWT_SECRET
    } else {
      process.env.NHOST_JWT_SECRET = previous
    }
    if (previousSubdomain === undefined) {
      delete process.env.NHOST_SUBDOMAIN
    } else {
      process.env.NHOST_SUBDOMAIN = previousSubdomain
    }
    if (previousRegion === undefined) {
      delete process.env.NHOST_REGION
    } else {
      process.env.NHOST_REGION = previousRegion
    }
    vi.unstubAllGlobals()
  })

  it('returns user id for a valid HS256 JWT', async () => {
    process.env.NHOST_JWT_SECRET = JSON.stringify({ type: 'HS256', key: SECRET_KEY })
    const token = mintHs256({
      sub: 'user-1',
      exp: Math.floor(Date.now() / 1000) + 60,
      'https://hasura.io/jwt/claims': {
        'x-hasura-user-id': 'user-1',
      },
    })

    await expect(readUserIdFromAccessToken(token)).resolves.toBe('user-1')
  })

  it('rejects forged or expired HS256 tokens', async () => {
    process.env.NHOST_JWT_SECRET = JSON.stringify({ type: 'HS256', key: SECRET_KEY })
    const forged = mintHs256(
      {
        sub: 'attacker',
        exp: Math.floor(Date.now() / 1000) + 60,
        'https://hasura.io/jwt/claims': { 'x-hasura-user-id': 'attacker' },
      },
      'wrong-secret',
    )
    const expired = mintHs256({
      sub: 'user-1',
      exp: Math.floor(Date.now() / 1000) - 10,
      'https://hasura.io/jwt/claims': { 'x-hasura-user-id': 'user-1' },
    })

    await expect(readUserIdFromAccessToken(forged)).resolves.toBeNull()
    await expect(readUserIdFromAccessToken(expired)).resolves.toBeNull()
  })

  it('rejects HS256 tokens signed with an RS256 public key (algorithm confusion, H3)', async () => {
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString()
    process.env.NHOST_JWT_SECRET = JSON.stringify({ type: 'RS256', key: pem })
    const forged = mintHs256(
      {
        sub: 'victim',
        exp: Math.floor(Date.now() / 1000) + 60,
        'https://hasura.io/jwt/claims': { 'x-hasura-user-id': 'victim' },
      },
      pem,
    )

    await expect(readUserIdFromAccessToken(forged)).resolves.toBeNull()
  })

  it('accepts the raw and nested secret formats already in use', async () => {
    const payload = {
      sub: 'user-2',
      exp: Math.floor(Date.now() / 1000) + 60,
      'https://hasura.io/jwt/claims': { 'x-hasura-user-id': 'user-2' },
    }
    process.env.NHOST_JWT_SECRET = SECRET_KEY
    await expect(readUserIdFromAccessToken(mintHs256(payload))).resolves.toBe('user-2')

    process.env.NHOST_JWT_SECRET = JSON.stringify(JSON.stringify({ type: 'hs256', key: SECRET_KEY }))
    await expect(readUserIdFromAccessToken(mintHs256(payload))).resolves.toBe('user-2')
  })

  it('verifies RS256 tokens via JWKS', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const jwk = publicKey.export({ format: 'jwk' }) as {
      kty: string
      n?: string
      e?: string
    }
    const kid = 'test-kid'
    const header = { alg: 'RS256', typ: 'JWT', kid }
    const payload = {
      sub: 'user-rs',
      exp: Math.floor(Date.now() / 1000) + 60,
      'https://hasura.io/jwt/claims': { 'x-hasura-user-id': 'user-rs' },
    }
    const unsigned = `${base64url(header)}.${base64url(payload)}`
    const signature = sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url')
    const token = `${unsigned}.${signature}`

    process.env.NHOST_SUBDOMAIN = 'demo'
    process.env.NHOST_REGION = 'eu-central-1'
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }],
        }),
      })),
    )

    await expect(readUserIdFromAccessToken(token)).resolves.toBe('user-rs')
  })
})

describe('unwrapHs256SecretKey', () => {
  it('ne renvoie une clé HMAC que pour un secret HS256', () => {
    expect(unwrapHs256SecretKey(JSON.stringify({ type: 'HS256', key: 'abc' }))).toBe('abc')
    expect(unwrapHs256SecretKey(JSON.stringify({ key: 'abc' }))).toBe('abc')
    expect(unwrapHs256SecretKey('raw-secret')).toBe('raw-secret')
    expect(unwrapHs256SecretKey(JSON.stringify({ type: 'HS512', key: 'abc' }))).toBeNull()
    expect(unwrapHs256SecretKey(JSON.stringify({ type: 'RS256', key: 'abc' }))).toBeNull()
    expect(unwrapHs256SecretKey(JSON.stringify({ type: 'Ed25519', key: 'abc' }))).toBeNull()
    expect(unwrapHs256SecretKey(JSON.stringify({ type: 'HS256' }))).toBeNull()
    expect(unwrapHs256SecretKey('   ')).toBeNull()
  })

  it('refuse une clé PEM même sans type ou avec un type HS256 erroné', () => {
    const pem = '-----BEGIN PUBLIC KEY-----\nMIIB\n-----END PUBLIC KEY-----'
    expect(unwrapHs256SecretKey(pem)).toBeNull()
    expect(unwrapHs256SecretKey(JSON.stringify({ key: pem }))).toBeNull()
    expect(unwrapHs256SecretKey(JSON.stringify({ type: 'HS256', key: pem }))).toBeNull()
  })
})
