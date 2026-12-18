import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { cancelActiveStripeSubscriptions, setStripeCancelAtPeriodEnd } from './stripe.ts'

type Call = { url: string; method: string }

function stubStripe(routes: Record<string, { status: number; body: unknown }>) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url, method })
      const key = `${method} ${url.replace('https://api.stripe.com/v1', '')}`
      const route = routes[key]
      if (!route) throw new Error(`unexpected ${key}`)
      return new Response(JSON.stringify(route.body), { status: route.status })
    }),
  )
  return calls
}

describe('cancelActiveStripeSubscriptions', () => {
  beforeEach(() => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('résilie un abonnement sub_ actif', async () => {
    const calls = stubStripe({
      'GET /subscriptions/sub_1': { status: 200, body: { id: 'sub_1', status: 'active' } },
      'DELETE /subscriptions/sub_1': { status: 200, body: { id: 'sub_1', status: 'canceled' } },
    })

    await expect(cancelActiveStripeSubscriptions('sub_1')).resolves.toBe(1)
    expect(calls.map((c) => c.method)).toEqual(['GET', 'DELETE'])
  })

  it('ignore un abonnement déjà résilié ou introuvable', async () => {
    stubStripe({
      'GET /subscriptions/sub_1': { status: 200, body: { id: 'sub_1', status: 'canceled' } },
    })
    await expect(cancelActiveStripeSubscriptions('sub_1')).resolves.toBe(0)

    stubStripe({
      'GET /subscriptions/sub_2': {
        status: 404,
        body: { error: { code: 'resource_missing', message: 'No such subscription' } },
      },
    })
    await expect(cancelActiveStripeSubscriptions('sub_2')).resolves.toBe(0)
  })

  it('résilie tous les abonnements actifs d’un client cus_', async () => {
    const calls = stubStripe({
      'GET /subscriptions?customer=cus_1&status=all&limit=100': {
        status: 200,
        body: {
          data: [
            { id: 'sub_a', status: 'active' },
            { id: 'sub_b', status: 'canceled' },
            { id: 'sub_c', status: 'past_due' },
          ],
        },
      },
      'DELETE /subscriptions/sub_a': { status: 200, body: { id: 'sub_a' } },
      'DELETE /subscriptions/sub_c': { status: 200, body: { id: 'sub_c' } },
    })

    await expect(cancelActiveStripeSubscriptions('cus_1')).resolves.toBe(2)
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(2)
  })

  it('remonte une erreur Stripe réelle (pas de suppression silencieuse)', async () => {
    stubStripe({
      'GET /subscriptions/sub_1': { status: 200, body: { id: 'sub_1', status: 'active' } },
      'DELETE /subscriptions/sub_1': { status: 500, body: { error: { message: 'api down' } } },
    })
    await expect(cancelActiveStripeSubscriptions('sub_1')).rejects.toThrow('api down')
  })

  it('ne fait rien sans référence', async () => {
    await expect(cancelActiveStripeSubscriptions(null)).resolves.toBe(0)
  })
})

describe('setStripeCancelAtPeriodEnd', () => {
  beforeEach(() => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('programme puis annule la résiliation en fin de période', async () => {
    const bodies: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        expect(url).toBe('https://api.stripe.com/v1/subscriptions/sub_1')
        expect(init?.method).toBe('POST')
        bodies.push(String(init?.body))
        return new Response(JSON.stringify({ id: 'sub_1', status: 'active' }), { status: 200 })
      }),
    )

    await setStripeCancelAtPeriodEnd('sub_1', true)
    await setStripeCancelAtPeriodEnd('sub_1', false)
    expect(bodies).toEqual(['cancel_at_period_end=true', 'cancel_at_period_end=false'])
  })

  it('remonte une erreur Stripe', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: { message: 'nope' } }), { status: 400 })),
    )
    await expect(setStripeCancelAtPeriodEnd('sub_1', true)).rejects.toThrow('nope')
  })
})
