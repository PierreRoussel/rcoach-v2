import { Capacitor } from '@capacitor/core'

export type BillingChannel = 'play' | 'apple' | 'stripe' | 'none'

export function resolveBillingChannel(): BillingChannel {
  if (!Capacitor.isNativePlatform()) {
    if (typeof window !== 'undefined') {
      return 'stripe'
    }
    return 'none'
  }

  const platform = Capacitor.getPlatform()
  if (platform === 'android') {
    return 'play'
  }

  if (platform === 'ios') {
    return 'apple'
  }

  return 'none'
}

export function isBillingAvailable(): boolean {
  return resolveBillingChannel() !== 'none'
}
