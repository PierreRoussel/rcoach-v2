import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  consumePersistentRateLimit,
  rateLimitKey,
  resetRateLimitForTests,
  type PersistentRateLimitStore,
} from './rate-limit'

/** Simule consume_rate_limit (fenêtre fixe, partagée entre « instances »). */
function memoryStore(clock: { now: number }): PersistentRateLimitStore {
  const rows = new Map<string, { count: number; start: number }>()
  return async (key, windowSeconds) => {
    const row = rows.get(key)
    const next =
      !row || row.start <= clock.now - windowSeconds * 1000
        ? { count: 1, start: clock.now }
        : { count: row.count + 1, start: row.start }
    rows.set(key, next)
    return { count: next.count, windowStart: new Date(next.start).toISOString() }
  }
}

describe('consumePersistentRateLimit (P2-15)', () => {
  beforeEach(() => resetRateLimitForTests())

  it('partage le compteur entre instances et renvoie le délai restant', async () => {
    const clock = { now: Date.parse('2026-12-01T10:00:00Z') }
    const store = memoryStore(clock)
    const opts = { limit: 2, windowMs: 60_000, store, now: clock.now }
    expect(await consumePersistentRateLimit('k', opts)).toEqual({ ok: true })
    expect(await consumePersistentRateLimit('k', opts)).toEqual({ ok: true })
    clock.now += 15_000
    expect(await consumePersistentRateLimit('k', { ...opts, now: clock.now })).toEqual({
      ok: false,
      retryAfterMs: 45_000,
    })
    clock.now += 46_000
    expect(await consumePersistentRateLimit('k', { ...opts, now: clock.now })).toEqual({ ok: true })
  })

  it('se replie sur la mémoire si la base est indisponible', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const store: PersistentRateLimitStore = async () => {
      throw new Error('down')
    }
    const opts = { limit: 1, windowMs: 60_000, store, now: 0 }
    expect(await consumePersistentRateLimit('x', opts)).toEqual({ ok: true })
    expect((await consumePersistentRateLimit('x', opts)).ok).toBe(false)
    warn.mockRestore()
  })

  it('ne stocke jamais le jeton brut', async () => {
    const key = await rateLimitKey('analyze-meal-text', 'secret-token-value')
    expect(key).toMatch(/^analyze-meal-text:[0-9a-f]{32}$/)
    expect(key).not.toContain('secret')
  })
})
