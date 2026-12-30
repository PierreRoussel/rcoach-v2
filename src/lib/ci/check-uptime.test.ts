import { describe, expect, it, vi } from 'vitest'

import { runCheck, runCheckOnce, UPTIME_CHECKS } from '../../../scripts/check-uptime.mjs'

const check = { name: 'Test', url: 'https://example.com', expect: (body: string) => body === 'ok' }
const reply = (body: string, status = 200) => async () => new Response(body, { status })

describe('check-uptime', () => {
  it('accepte un 200 au contenu attendu', async () => {
    expect(await runCheckOnce(check, { fetchImpl: reply('ok') })).toBeNull()
  })

  it('refuse un autre statut, un autre contenu et une panne réseau', async () => {
    expect(await runCheckOnce(check, { fetchImpl: reply('ok', 503) })).toBe('HTTP 503')
    expect(await runCheckOnce(check, { fetchImpl: reply('page d’erreur') })).toBe('contenu inattendu')
    expect(await runCheckOnce(check, { fetchImpl: () => Promise.reject(new Error('coupé')) })).toContain('coupé')
  })

  it('la page anti-robots ne vaut réponse que pour le domaine, pas une autre erreur 403', async () => {
    const challenge = async () => new Response('', { status: 403, headers: { 'cf-mitigated': 'challenge' } })
    const domain = { ...check, allowChallenge: true }
    expect(await runCheckOnce(domain, { fetchImpl: challenge })).toBeNull()
    expect(await runCheckOnce(domain, { fetchImpl: reply('', 403) })).toBe('HTTP 403')
    expect(await runCheckOnce(check, { fetchImpl: challenge })).toBe('HTTP 403')
  })

  it('réessaie avant d’échouer', async () => {
    const recovers = vi.fn().mockRejectedValueOnce(new Error('coupé')).mockImplementation(reply('ok'))
    expect(await runCheck(check, { fetchImpl: recovers, delayMs: 0 })).toMatchObject({ ok: true, attempts: 2 })

    const down = vi.fn().mockImplementation(reply('', 500))
    expect(await runCheck(check, { fetchImpl: down, attempts: 3, delayMs: 0 })).toMatchObject({
      ok: false,
      failure: 'HTTP 500',
    })
    expect(down).toHaveBeenCalledTimes(3)
  })

  it('une réponse GraphQL en erreur ou non JSON est un échec', async () => {
    const graphql = UPTIME_CHECKS.find((entry) => entry.name.startsWith('GraphQL'))!
    expect(await runCheckOnce(graphql, { fetchImpl: reply('{"errors":[]}') })).toBe('contenu inattendu')
    expect(await runCheckOnce(graphql, { fetchImpl: reply('<html>') })).not.toBeNull()
  })
})
