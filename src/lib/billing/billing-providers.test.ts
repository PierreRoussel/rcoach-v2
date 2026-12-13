import { describe, expect, it } from 'vitest'

import { billingProviderLabel, isStoreManagedProvider } from './billing-providers'

describe('billing providers', () => {
  it('treats Play, Stripe and Apple as store-managed', () => {
    expect(isStoreManagedProvider('play')).toBe(true)
    expect(isStoreManagedProvider('stripe')).toBe(true)
    expect(isStoreManagedProvider('apple')).toBe(true)
    expect(isStoreManagedProvider('none')).toBe(false)
    expect(isStoreManagedProvider('revenuecat')).toBe(false)
  })

  it('labels Apple IAP as App Store', () => {
    expect(billingProviderLabel('apple')).toBe('App Store')
    expect(billingProviderLabel('play')).toBe('Google Play')
  })
})
