import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import playSyncSubscriptions from '../play-sync-subscriptions/index.ts'
import { applyPlaySubscription } from './play-subscription.ts'
import { applyBillingSubscription } from './subscription.ts'

function call(headers: Record<string, string>, method = 'POST') {
  const out = { status: 0, body: null as unknown }
  const res = {
    status(code: number) {
      out.status = code
      return res
    },
    json(body: unknown) {
      out.body = body
    },
  }
  return playSyncSubscriptions({ method, headers }, res).then(() => out)
}

const fetchMock = vi.fn()

function hasura(data: unknown) {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ data }) })
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('NHOST_WEBHOOK_SECRET', 'secret')
  vi.stubEnv('NHOST_SUBDOMAIN', 'test')
  vi.stubEnv('NHOST_REGION', 'eu')
  vi.stubEnv('NHOST_ADMIN_SECRET', 'admin')
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('play-sync-subscriptions', () => {
  it('refuse un appel sans le secret, sans rien lire', async () => {
    expect((await call({})).status).toBe(401)
    expect((await call({ 'nhost-webhook-secret': 'faux!!' })).status).toBe(401)
    expect((await call({ 'nhost-webhook-secret': 'secret' }, 'GET')).status).toBe(405)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('lot vide : 200', async () => {
    hasura({ urgent: [], older: [] })
    expect(await call({ 'nhost-webhook-secret': 'secret' })).toMatchObject({
      status: 200,
      body: { ok: true, checked: 0 },
    })
  })
})

describe('enregistrement', () => {
  const play = {
    userId: 'u',
    status: 'active' as const,
    billingPeriod: 'monthly' as const,
    currentPeriodEnd: '2027-01-01T00:00:00Z',
    purchaseToken: 't',
    linkedPurchaseToken: null,
  }

  it('aucune ligne renvoyée : token lié à un autre compte', async () => {
    hasura({ apply_play_subscription: [] })
    expect(await applyPlaySubscription(play)).toBe(false)
    hasura({ apply_play_subscription: [{ id: '1' }] })
    expect(await applyPlaySubscription(play)).toBe(true)
  })

  it('apply_billing_subscription : accepte la ligne unique renvoyée par Hasura', async () => {
    const input = {
      userId: 'u',
      tier: 'premium' as const,
      status: 'active' as const,
      billingPeriod: null,
      currentPeriodEnd: null,
      provider: 'stripe' as const,
      providerRef: 'r',
    }
    hasura({ apply_billing_subscription: { id: '1' } })
    expect((await applyBillingSubscription(input)).id).toBe('1')
    hasura({ apply_billing_subscription: null })
    await expect(applyBillingSubscription(input)).rejects.toThrow()
  })
})
