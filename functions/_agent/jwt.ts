import { createHmac } from 'node:crypto'

type JwtSecretConfig = {
  type?: string
  key?: string
}

function base64url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input
  return buf.toString('base64url')
}

export function readJwtSecretKey(env: NodeJS.ProcessEnv = process.env): string {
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

/** Short-lived Hasura user JWT — data plane only (never admin secret). */
export function mintUserJwt(
  userId: string,
  options?: { ttlSeconds?: number; secretKey?: string },
): string {
  const secretKey = options?.secretKey ?? readJwtSecretKey()
  const ttlSeconds = options?.ttlSeconds ?? 15 * 60
  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'HS256', typ: 'JWT' }
  const payload = {
    sub: userId,
    iat: now,
    exp: now + ttlSeconds,
    iss: 'rcoach-agent-gateway',
    'https://hasura.io/jwt/claims': {
      'x-hasura-allowed-roles': ['user'],
      'x-hasura-default-role': 'user',
      'x-hasura-user-id': userId,
      'x-hasura-user-is-anonymous': 'false',
    },
  }

  const unsigned = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`
  const signature = createHmac('sha256', secretKey).update(unsigned).digest('base64url')
  return `${unsigned}.${signature}`
}
