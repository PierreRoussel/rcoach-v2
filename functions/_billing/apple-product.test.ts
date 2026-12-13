import { afterEach, describe, expect, it } from 'vitest'

import {
  billingPeriodFromAppleProductId,
  readAppleBundleId,
  readAppleProductIds,
} from './apple-product.ts'

describe('apple-product', () => {
  const previousMonthly = process.env.APPLE_PRODUCT_MONTHLY
  const previousAnnual = process.env.APPLE_PRODUCT_ANNUAL
  const previousBundle = process.env.APPLE_BUNDLE_ID

  afterEach(() => {
    if (previousMonthly === undefined) {
      delete process.env.APPLE_PRODUCT_MONTHLY
    } else {
      process.env.APPLE_PRODUCT_MONTHLY = previousMonthly
    }
    if (previousAnnual === undefined) {
      delete process.env.APPLE_PRODUCT_ANNUAL
    } else {
      process.env.APPLE_PRODUCT_ANNUAL = previousAnnual
    }
    if (previousBundle === undefined) {
      delete process.env.APPLE_BUNDLE_ID
    } else {
      process.env.APPLE_BUNDLE_ID = previousBundle
    }
  })

  it('maps env product ids to billing periods', () => {
    process.env.APPLE_PRODUCT_MONTHLY = 'com.rcoach.app.premium.monthly'
    process.env.APPLE_PRODUCT_ANNUAL = 'com.rcoach.app.premium.annual'
    const ids = readAppleProductIds()
    expect(billingPeriodFromAppleProductId('com.rcoach.app.premium.monthly', ids)).toBe(
      'monthly',
    )
    expect(billingPeriodFromAppleProductId('com.rcoach.app.premium.annual', ids)).toBe('annual')
    expect(billingPeriodFromAppleProductId('other', ids)).toBeNull()
  })

  it('defaults bundle id to com.rcoach.app', () => {
    delete process.env.APPLE_BUNDLE_ID
    expect(readAppleBundleId()).toBe('com.rcoach.app')
  })
})
