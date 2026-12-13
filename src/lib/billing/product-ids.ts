export type BillingPeriod = 'monthly' | 'annual'

export type StoreProductIds = {
  monthly: string
  annual: string
}

export type PlayProductIds = StoreProductIds
export type AppleProductIds = StoreProductIds

export function readPlayProductIds(): PlayProductIds {
  return {
    monthly:
      import.meta.env.VITE_PLAY_PRODUCT_MONTHLY?.trim() || 'rcoach_premium_monthly',
    annual:
      import.meta.env.VITE_PLAY_PRODUCT_ANNUAL?.trim() || 'rcoach_premium_annual',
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

export function playProductIdForBillingPeriod(
  billingPeriod: BillingPeriod,
  ids: PlayProductIds = readPlayProductIds(),
): string {
  return billingPeriod === 'annual' ? ids.annual : ids.monthly
}

export function readAppleProductIds(): AppleProductIds {
  return {
    monthly:
      import.meta.env.VITE_APPLE_PRODUCT_MONTHLY?.trim() ||
      import.meta.env.VITE_PLAY_PRODUCT_MONTHLY?.trim() ||
      'rcoach_premium_monthly',
    annual:
      import.meta.env.VITE_APPLE_PRODUCT_ANNUAL?.trim() ||
      import.meta.env.VITE_PLAY_PRODUCT_ANNUAL?.trim() ||
      'rcoach_premium_annual',
  }
}

export function billingPeriodFromAppleProductId(
  productId: string,
  ids: AppleProductIds = readAppleProductIds(),
): BillingPeriod | null {
  return billingPeriodFromPlayProductId(productId, ids)
}

export function appleProductIdForBillingPeriod(
  billingPeriod: BillingPeriod,
  ids: AppleProductIds = readAppleProductIds(),
): string {
  return billingPeriod === 'annual' ? ids.annual : ids.monthly
}
