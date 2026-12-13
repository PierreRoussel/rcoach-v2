import type { BillingPeriod } from './subscription.ts'

export type AppleProductIds = {
  monthly: string
  annual: string
}

export function readAppleProductIds(env: NodeJS.ProcessEnv = process.env): AppleProductIds {
  return {
    monthly:
      env.APPLE_PRODUCT_MONTHLY?.trim() ||
      env.PLAY_PRODUCT_MONTHLY?.trim() ||
      'rcoach_premium_monthly',
    annual:
      env.APPLE_PRODUCT_ANNUAL?.trim() ||
      env.PLAY_PRODUCT_ANNUAL?.trim() ||
      'rcoach_premium_annual',
  }
}

export function billingPeriodFromAppleProductId(
  productId: string,
  ids: AppleProductIds = readAppleProductIds(),
): BillingPeriod | null {
  if (productId === ids.monthly) {
    return 'monthly'
  }

  if (productId === ids.annual) {
    return 'annual'
  }

  return null
}

export function readAppleBundleId(env: NodeJS.ProcessEnv = process.env): string {
  return env.APPLE_BUNDLE_ID?.trim() || 'com.rcoach.app'
}

export function readAppleSharedSecret(env: NodeJS.ProcessEnv = process.env): string {
  const value = env.APPLE_SHARED_SECRET?.trim()
  if (!value) {
    throw new Error('Missing APPLE_SHARED_SECRET.')
  }

  return value
}
