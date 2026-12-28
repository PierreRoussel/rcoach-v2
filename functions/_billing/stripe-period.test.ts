import { describe, expect, it } from 'vitest'

import { readInvoiceSubscriptionId, readStripePeriodEnd } from './stripe-period.ts'

const END = 1_800_000_000
const ISO = new Date(END * 1000).toISOString()

describe('readStripePeriodEnd', () => {
  it('lit la date sur l’abonnement (API avant basil)', () => {
    expect(readStripePeriodEnd({ current_period_end: END })).toBe(ISO)
  })

  it('lit la date sur les lignes (API basil et suivantes)', () => {
    expect(readStripePeriodEnd({ items: { data: [{ current_period_end: END }] } })).toBe(ISO)
  })

  it('retient la première échéance quand les lignes diffèrent', () => {
    expect(
      readStripePeriodEnd({
        items: { data: [{ current_period_end: END + 500 }, { current_period_end: END }] },
      }),
    ).toBe(ISO)
  })

  it('renvoie null sans date au lieu de lever une RangeError', () => {
    expect(readStripePeriodEnd({})).toBeNull()
    expect(readStripePeriodEnd({ items: { data: [{}] } })).toBeNull()
  })
})

describe('readInvoiceSubscriptionId', () => {
  it('accepte les deux emplacements', () => {
    expect(readInvoiceSubscriptionId({ subscription: 'sub_1' })).toBe('sub_1')
    expect(
      readInvoiceSubscriptionId({
        parent: { subscription_details: { subscription: 'sub_2' } },
      }),
    ).toBe('sub_2')
    expect(readInvoiceSubscriptionId({ parent: null })).toBeNull()
  })
})
