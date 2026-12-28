import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  isCoachProSubscription,
  readCoachProPriceId,
  shouldReplaceCoachSubscription,
  toCoachSubscriptionRow,
} from './coach-subscription.ts'
import { createCheckoutSession } from './stripe.ts'

const END = 1_800_000_000
const stripeSub = (over = {}) => ({
  id: 'sub_new',
  status: 'active',
  metadata: { userId: 'u1', product: 'coach_pro' },
  items: { data: [{ current_period_end: END, price: { recurring: { interval: 'year' } } }] },
  ...over,
})

describe('abonnement Coach Pro', () => {
  it('reconnaît Coach Pro sans confondre avec le Premium athlète', () => {
    expect(isCoachProSubscription(stripeSub())).toBe(true)
    expect(isCoachProSubscription({ metadata: { userId: 'u1' } })).toBe(false)
    expect(isCoachProSubscription({})).toBe(false)
  })

  it('traduit l’abonnement Stripe en ligne', () => {
    expect(toCoachSubscriptionRow('u1', stripeSub())).toEqual({
      user_id: 'u1',
      status: 'active',
      billing_period: 'annual',
      current_period_end: new Date(END * 1000).toISOString(),
      stripe_subscription_id: 'sub_new',
    })
  })

  it('n’ouvre pas Pro tant que le premier paiement n’a pas abouti', () => {
    expect(toCoachSubscriptionRow('u1', stripeSub({ status: 'incomplete' })).status).toBe('past_due')
  })

  it('ignore la fin tardive d’un ancien abonnement', () => {
    const current = toCoachSubscriptionRow('u1', stripeSub())
    const old = toCoachSubscriptionRow('u1', stripeSub({ id: 'sub_old', status: 'canceled' }))
    expect(shouldReplaceCoachSubscription(current, old)).toBe(false)
    expect(shouldReplaceCoachSubscription(old, current)).toBe(true)
    expect(shouldReplaceCoachSubscription(null, current)).toBe(true)
  })

  it('refuse un tarif non configuré', () => {
    expect(() => readCoachProPriceId('monthly', {})).toThrow(/Coach Pro price/)
    expect(readCoachProPriceId('annual', { STRIPE_PRICE_COACH_PRO_ANNUAL: ' price_a ' })).toBe('price_a')
  })
})

describe('createCheckoutSession', () => {
  beforeEach(() => vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x'))
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('marque le produit sur la session et l’abonnement, uniquement pour Coach Pro', async () => {
    const bodies: URLSearchParams[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(init.body as URLSearchParams)
        return new Response(JSON.stringify({ id: 'cs_1', url: 'https://checkout' }))
      }),
    )
    const base = { userId: 'u1', priceId: 'price_1', successUrl: 'https://a', cancelUrl: 'https://b' }
    await createCheckoutSession({ ...base, product: 'coach_pro' })
    await createCheckoutSession(base)

    expect(bodies[0]!.get('subscription_data[metadata][product]')).toBe('coach_pro')
    expect(bodies[0]!.get('metadata[product]')).toBe('coach_pro')
    expect(bodies[1]!.has('metadata[product]')).toBe(false)
  })
})
