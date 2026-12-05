import type { BillingPeriod } from './subscription.ts'

export type PlayProductIds = {
  monthly: string
  annual: string
}

export function readPlayProductIds(env: NodeJS.ProcessEnv = process.env): PlayProductIds {
  return {
    monthly: env.PLAY_PRODUCT_MONTHLY?.trim() || 'rcoach_premium_monthly',
    annual: env.PLAY_PRODUCT_ANNUAL?.trim() || 'rcoach_premium_annual',
  }
}

export function billingPeriodFromPlayProductId(
  productId: string,
  ids: PlayProductIds = readPlayProductIds(),
): BillingPeriod | null {
  if (productId === ids.monthly) {
    return 'monthly'
  }

  if (productId === ids.annual) {
    return 'annual'
  }

  return null
}
