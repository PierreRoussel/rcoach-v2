import { createHmac, createPublicKey, createVerify, timingSafeEqual } from 'node:crypto'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type JwtSecretConfig = {
  type?: string
  key?: string
}

type JwkRsa = {
  kty: string
  kid?: string
  alg?: string
  n?: string
  e?: string
  use?: string
}

type JwksResponse = {
  keys: JwkRsa[]
}

let jwksCache: { fetchedAt: number; keys: JwkRsa[] } | null = null
const JWKS_TTL_MS = 60 * 60 * 1000

export function readBearerToken(headers: FunctionRequest['headers']): string | null {
  const raw = headers.authorization ?? headers.Authorization
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value?.startsWith('Bearer ')) {
    return null
  }

  return value.slice('Bearer '.length).trim()
}

export function readJsonBody<T>(body: unknown): T | null {
  const payload =
    typeof body === 'string'
      ? (() => {
          try {
            return JSON.parse(body) as unknown
          } catch {
            return null
          }
        })()
      : body

  if (!payload || typeof payload !== 'object') {
    return null
  }

  return payload as T
}

/** Types de clé qui autorisent la vérification HMAC SHA-256 (format Hasura `{ type, key }`). */
const HS256_KEY_TYPES = new Set(['HS256'])

function looksLikeAsymmetricKey(key: string): boolean {
  return /-----BEGIN [A-Z ]*(PUBLIC|PRIVATE) KEY-----|-----BEGIN CERTIFICATE-----/.test(key)
}

/**
 * Clé HMAC utilisable pour un jeton `alg: HS256`, ou `null`.
 * Audit sécurité H3 : une clé publique RS256 (connue de tous via JWKS) ne doit jamais
 * servir de secret HMAC, sinon un attaquant forge un jeton HS256 signé avec elle.
 * Formats acceptés (inchangés) : `{"type":"HS256","key":"…"}`, JSON imbriqué en chaîne,
 * ou secret brut non JSON. Tout autre `type` (RS256, RS512, HS512, Ed25519…) est refusé.
 */
export function unwrapHs256SecretKey(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }

  let parsed: JwtSecretConfig | string
  try {
    parsed = JSON.parse(trimmed) as JwtSecretConfig | string
  } catch {
    return looksLikeAsymmetricKey(trimmed) ? null : trimmed
  }

  if (typeof parsed === 'string') {
    return unwrapHs256SecretKey(parsed)
  }
  if (!parsed || typeof parsed !== 'object') {
    return null
  }

  const type = typeof parsed.type === 'string' ? parsed.type.trim().toUpperCase() : null
  if (type !== null && !HS256_KEY_TYPES.has(type)) {
    return null
  }

  const key = parsed.key?.trim()
  if (!key) {
    return null
  }
  if (key.startsWith('{')) {
    return unwrapHs256SecretKey(key)
  }
  return looksLikeAsymmetricKey(key) ? null : key
}

function readSymmetricJwtSecretKey(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = env.NHOST_JWT_SECRET
  if (!raw?.trim()) {
    return null
  }

  return unwrapHs256SecretKey(raw)
}

function timingSafeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) {
    return false
  }

  return timingSafeEqual(left, right)
}

function decodeJwtPart(part: string): Record<string, unknown> | null {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

function readUserIdFromPayload(payload: Record<string, unknown>): string | null {
  const exp = typeof payload.exp === 'number' ? payload.exp : null
  if (exp == null || exp * 1000 <= Date.now()) {
    return null
  }

  const hasuraClaims = payload['https://hasura.io/jwt/claims'] as
    | Record<string, string>
    | undefined

  return hasuraClaims?.['x-hasura-user-id'] ?? (typeof payload.sub === 'string' ? payload.sub : null)
}

function verifyHs256(
  headerB64: string,
  payloadB64: string,
  signatureB64: string,
  secretKey: string,
): boolean {
  const unsigned = `${headerB64}.${payloadB64}`
  const expected = createHmac('sha256', secretKey).update(unsigned).digest('base64url')
  return timingSafeEqualString(signatureB64, expected)
}

async function fetchJwksKeys(env: NodeJS.ProcessEnv = process.env): Promise<JwkRsa[]> {
  const now = Date.now()
  if (jwksCache && now - jwksCache.fetchedAt < JWKS_TTL_MS) {
    return jwksCache.keys
  }

  const subdomain = env.NHOST_SUBDOMAIN?.trim()
  const region = env.NHOST_REGION?.trim()
  if (!subdomain || !region) {
    return []
  }

  const url = `https://${subdomain}.auth.${region}.nhost.run/v1/.well-known/jwks.json`
  const response = await fetch(url)
  if (!response.ok) {
    return []
  }

  const body = (await response.json()) as JwksResponse
  const keys = Array.isArray(body.keys) ? body.keys : []
  jwksCache = { fetchedAt: now, keys }
  return keys
}

function verifyRs256(
  headerB64: string,
  payloadB64: string,
  signatureB64: string,
  jwk: JwkRsa,
): boolean {
  try {
    const key = createPublicKey({ key: jwk, format: 'jwk' })
    const verifier = createVerify('RSA-SHA256')
    verifier.update(`${headerB64}.${payloadB64}`)
    verifier.end()
    return verifier.verify(key, Buffer.from(signatureB64, 'base64url'))
  } catch {
    return false
  }
}

/** Verify Nhost access token (RS256 via JWKS, or HS256 via NHOST_JWT_SECRET) then return user id. */
export async function readUserIdFromAccessToken(accessToken: string): Promise<string | null> {
  const parts = accessToken.split('.')
  if (parts.length !== 3) {
    return null
  }

  const [headerB64, payloadB64, signatureB64] = parts
  if (!headerB64 || !payloadB64 || !signatureB64) {
    return null
  }

  const header = decodeJwtPart(headerB64)
  const payload = decodeJwtPart(payloadB64)
  if (!header || !payload) {
    return null
  }

  const alg = typeof header.alg === 'string' ? header.alg : null
  let signatureOk: boolean

  if (alg === 'RS256') {
    const keys = await fetchJwksKeys()
    const kid = typeof header.kid === 'string' ? header.kid : null
    const candidates = kid ? keys.filter((key) => key.kid === kid) : keys
    signatureOk = candidates.some((jwk) =>
      verifyRs256(headerB64, payloadB64, signatureB64, jwk),
    )
  } else if (alg === 'HS256') {
    const secretKey = readSymmetricJwtSecretKey()
    if (!secretKey) {
      return null
    }
    signatureOk = verifyHs256(headerB64, payloadB64, signatureB64, secretKey)
  } else {
    return null
  }

  if (!signatureOk) {
    return null
  }

  return readUserIdFromPayload(payload)
}
