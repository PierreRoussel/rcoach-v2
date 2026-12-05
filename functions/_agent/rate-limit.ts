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
