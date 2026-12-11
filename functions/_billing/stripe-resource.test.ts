import { describe, expect, it } from 'vitest'

import { isStripeResourceMissing } from './stripe-resource.ts'

describe('isStripeResourceMissing', () => {
  it('detects Stripe resource_missing code', () => {
    expect(
      isStripeResourceMissing(400, {
        error: { code: 'resource_missing', message: 'No such customer: cus_x' },
      }),
    ).toBe(true)
  })

  it('detects 404', () => {
    expect(isStripeResourceMissing(404, {})).toBe(true)
  })

  it('ignores unrelated errors', () => {
    expect(
      isStripeResourceMissing(402, {
        error: { code: 'card_declined', message: 'Your card was declined.' },
      }),
    ).toBe(false)
  })
})
