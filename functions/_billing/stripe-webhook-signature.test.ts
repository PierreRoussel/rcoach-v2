import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { verifyStripeSignature } from './stripe-webhook-signature.ts'

function sign(payload: string, secret: string, timestamp: number): string {
  const digest = createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`, 'utf8')
    .digest('hex')
  return `t=${timestamp},v1=${digest}`
}

describe('verifyStripeSignature', () => {
  const secret = 'whsec_test'
  const payload = '{"id":"evt_1"}'

  it('accepts a fresh valid signature', () => {
    const now = 1_700_000_000
    const header = sign(payload, secret, now)
    expect(verifyStripeSignature(payload, header, secret, now)).toBe(true)
  })

  it('rejects signatures older than the tolerance window', () => {
    const now = 1_700_000_000
    const header = sign(payload, secret, now - 600)
    expect(verifyStripeSignature(payload, header, secret, now)).toBe(false)
  })
})
