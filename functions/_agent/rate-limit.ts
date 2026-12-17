type Bucket = { count: number; resetAt: number }

const buckets = new Map<string, Bucket>()

/** Best-effort in-memory rate limit (per function isolate). */
export function consumeRateLimit(
  key: string,
  options?: { limit?: number; windowMs?: number; now?: number },
): { ok: true } | { ok: false; retryAfterMs: number } {
  const limit = options?.limit ?? 60
  const windowMs = options?.windowMs ?? 60_000
  const now = options?.now ?? Date.now()
  const current = buckets.get(key)

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true }
  }

  if (current.count >= limit) {
    return { ok: false, retryAfterMs: Math.max(0, current.resetAt - now) }
  }

  current.count += 1
  return { ok: true }
}

export function resetRateLimitForTests() {
  buckets.clear()
}

export type RateLimitResult = { ok: true } | { ok: false; retryAfterMs: number }

export type PersistentRateLimitStore = (
  key: string,
  windowSeconds: number,
) => Promise<{ count: number; windowStart: string }>

const CONSUME_RATE_LIMIT = `
  mutation ConsumeRateLimit($key: String!, $window: Int!) {
    consume_rate_limit(args: { p_key: $key, p_window_seconds: $window }) {
      count
      window_start
    }
  }
`

/** Stockage Postgres (table function_rate_limits), partagé entre instances. */
export const hasuraRateLimitStore: PersistentRateLimitStore = async (key, windowSeconds) => {
  const { graphqlAdminRequest } = await import('../_exercise/hasura.ts')
  const data = await graphqlAdminRequest<{
    consume_rate_limit: Array<{ count: number; window_start: string }>
  }>(CONSUME_RATE_LIMIT, { key, window: windowSeconds })
  const row = data.consume_rate_limit[0]
  if (!row) throw new Error('consume_rate_limit: aucune ligne')
  return { count: row.count, windowStart: row.window_start }
}

/** Empreinte stable d'une clé (jamais de jeton brut en base). */
export async function rateLimitKey(scope: string, subject: string): Promise<string> {
  const { createHash } = await import('node:crypto')
  return `${scope}:${createHash('sha256').update(subject).digest('hex').slice(0, 32)}`
}

/**
 * P2-15 — rate limit persistant (partagé entre instances). Repli sur le compteur
 * en mémoire si la base est injoignable : on ne bloque jamais un utilisateur
 * à cause d'une panne du limiteur.
 */
export async function consumePersistentRateLimit(
  key: string,
  options?: { limit?: number; windowMs?: number; now?: number; store?: PersistentRateLimitStore },
): Promise<RateLimitResult> {
  const limit = options?.limit ?? 60
  const windowMs = options?.windowMs ?? 60_000
  const store = options?.store ?? hasuraRateLimitStore
  try {
    const { count, windowStart } = await store(key, Math.max(1, Math.round(windowMs / 1000)))
    if (count <= limit) return { ok: true }
    const now = options?.now ?? Date.now()
    return { ok: false, retryAfterMs: Math.max(0, new Date(windowStart).getTime() + windowMs - now) }
  } catch (error) {
    console.warn('[rate-limit] stockage persistant indisponible, repli mémoire', error)
    return consumeRateLimit(key, { limit, windowMs, now: options?.now })
  }
}
