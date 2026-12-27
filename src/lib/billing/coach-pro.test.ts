import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { coachProCheckoutUrls, hasManageableCoachPro, isCoachProCheckoutEnabled } from './coach-pro'

describe('Coach Pro', () => {
  beforeEach(() => vi.stubGlobal('window', {}))
  afterEach(() => vi.unstubAllGlobals())

  it('reste fermé sans activation explicite', () => {
    expect(isCoachProCheckoutEnabled('')).toBe(false)
    expect(isCoachProCheckoutEnabled('false')).toBe(false)
    expect(isCoachProCheckoutEnabled('true')).toBe(true)
  })

  it('ne propose pas un second abonnement en cas d’impayé', () => {
    const row = { billing_period: 'monthly', current_period_end: null } as const
    expect(hasManageableCoachPro({ ...row, status: 'past_due' })).toBe(true)
    expect(hasManageableCoachPro({ ...row, status: 'canceled' })).toBe(false)
    expect(hasManageableCoachPro(null)).toBe(false)
  })

  it('ramène sur les tarifs coach', () => {
    expect(coachProCheckoutUrls('https://rcoach.fr').successUrl).toBe(
      'https://rcoach.fr/pour-les-coachs?coachCheckout=success#tarifs',
    )
  })
})
