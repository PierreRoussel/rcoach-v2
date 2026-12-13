import { describe, expect, it } from 'vitest'

import {
  isAppleSandboxRetryStatus,
  pickLatestAppleSubscription,
} from './apple-receipt.ts'

describe('apple-receipt', () => {
  it('picks the latest uncancelled transaction for the product', () => {
    const latest = pickLatestAppleSubscription(
      {
        status: 0,
        latest_receipt_info: [
          {
            product_id: 'rcoach_premium_monthly',
            original_transaction_id: 'orig-1',
            expires_date_ms: '1000',
          },
          {
            product_id: 'rcoach_premium_monthly',
            original_transaction_id: 'orig-1',
            expires_date_ms: '5000',
          },
          {
            product_id: 'rcoach_premium_annual',
            original_transaction_id: 'orig-2',
            expires_date_ms: '9000',
          },
        ],
      },
      'rcoach_premium_monthly',
    )

    expect(latest?.expires_date_ms).toBe('5000')
    expect(latest?.original_transaction_id).toBe('orig-1')
  })

  it('ignores cancelled transactions', () => {
    const latest = pickLatestAppleSubscription(
      {
        status: 0,
        latest_receipt_info: [
          {
            product_id: 'rcoach_premium_monthly',
            expires_date_ms: '9000',
            cancellation_date_ms: '8000',
          },
        ],
      },
      'rcoach_premium_monthly',
    )

    expect(latest).toBeNull()
  })

  it('detects sandbox retry status 21007', () => {
    expect(isAppleSandboxRetryStatus(21007)).toBe(true)
    expect(isAppleSandboxRetryStatus(0)).toBe(false)
  })
})
