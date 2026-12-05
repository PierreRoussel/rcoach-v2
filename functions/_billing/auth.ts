import { createHmac, timingSafeEqual } from 'node:crypto'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type JwtSecretConfig = {
  type?: string
  key?: string
}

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

function readJwtSecretKey(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.NHOST_JWT_SECRET
  if (!raw?.trim()) {
    throw new Error('NHOST_JWT_SECRET manquant.')
  }

  const parsed = JSON.parse(raw) as JwtSecretConfig
  if (!parsed.key?.trim()) {
    throw new Error('NHOST_JWT_SECRET.key manquant.')
  }

  return parsed.key
}

function timingSafeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) {
    return false
  }

  return timingSafeEqual(left, right)
}

/** Verify HS256 Nhost/Hasura JWT then return Hasura user id (or sub). */
export async function readUserIdFromAccessToken(accessToken: string): Promise<string | null> {
  const parts = accessToken.split('.')
  if (parts.length !== 3) {
    return null
  }

  const [headerB64, payloadB64, signatureB64] = parts
  if (!headerB64 || !payloadB64 || !signatureB64) {
    return null
  }

  let secretKey: string
  try {
    secretKey = readJwtSecretKey()
  } catch {
    return null
  }

  const unsigned = `${headerB64}.${payloadB64}`
  const expected = createHmac('sha256', secretKey).update(unsigned).digest('base64url')
  if (!timingSafeEqualString(signatureB64, expected)) {
    return null
  }

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string
    }
    if (header.alg !== 'HS256') {
      return null
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >

    const exp = typeof payload.exp === 'number' ? payload.exp : null
    if (exp == null || exp * 1000 <= Date.now()) {
      return null
    }

    const hasuraClaims = payload['https://hasura.io/jwt/claims'] as
      | Record<string, string>
      | undefined

    return hasuraClaims?.['x-hasura-user-id'] ?? (typeof payload.sub === 'string' ? payload.sub : null)
  } catch {
    return null
  }
}
