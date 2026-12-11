import { describe, expect, it } from 'vitest'

import { readStripeWebhookRawBody } from './stripe-webhook-body.ts'

describe('readStripeWebhookRawBody', () => {
  it('prefers string rawBody', () => {
    expect(
      readStripeWebhookRawBody({
        rawBody: '{"id":"evt_1"}',
        body: { id: 'evt_1' },
      }),
    ).toBe('{"id":"evt_1"}')
  })

  it('decodes Uint8Array rawBody', () => {
    const raw = '{"id":"evt_1"}'
    expect(
      readStripeWebhookRawBody({
        rawBody: new TextEncoder().encode(raw),
      }),
    ).toBe(raw)
  })

  it('accepts a plain string body', () => {
    expect(readStripeWebhookRawBody({ body: '{"id":"evt_1"}' })).toBe(
      '{"id":"evt_1"}',
    )
  })

  it('refuses parsed JSON objects (would break Stripe signatures)', () => {
    expect(readStripeWebhookRawBody({ body: { id: 'evt_1' } })).toBeNull()
  })
})
