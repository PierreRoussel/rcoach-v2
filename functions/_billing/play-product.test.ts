import { afterEach, describe, expect, it } from 'vitest'

import { billingPeriodFromPlayProductId, readPlayProductIds } from './play-product.ts'

describe('play-product', () => {
  const previousMonthly = process.env.PLAY_PRODUCT_MONTHLY
  const previousAnnual = process.env.PLAY_PRODUCT_ANNUAL

  afterEach(() => {
    if (previousMonthly === undefined) {
      delete process.env.PLAY_PRODUCT_MONTHLY
    } else {
      process.env.PLAY_PRODUCT_MONTHLY = previousMonthly
    }
    if (previousAnnual === undefined) {
      delete process.env.PLAY_PRODUCT_ANNUAL
    } else {
      process.env.PLAY_PRODUCT_ANNUAL = previousAnnual
    }
  })

  it('maps env product ids to billing periods', () => {
    process.env.PLAY_PRODUCT_MONTHLY = 'sku_month'
    process.env.PLAY_PRODUCT_ANNUAL = 'sku_year'
    const ids = readPlayProductIds()
    expect(billingPeriodFromPlayProductId('sku_month', ids)).toBe('monthly')
    expect(billingPeriodFromPlayProductId('sku_year', ids)).toBe('annual')
    expect(billingPeriodFromPlayProductId('other', ids)).toBeNull()
  })
})
