import type { SubscriptionProvider } from '@/lib/graphql/operations'

export const STORE_MANAGED_PROVIDERS = ['play', 'stripe', 'apple'] as const

export type StoreManagedProvider = (typeof STORE_MANAGED_PROVIDERS)[number]

export function isStoreManagedProvider(
  provider: string | null | undefined,
): provider is StoreManagedProvider {
  return (
    provider === 'play' || provider === 'stripe' || provider === 'apple'
  )
}

export function billingProviderLabel(provider: SubscriptionProvider | string): string {
  switch (provider) {
    case 'play':
      return 'Google Play'
    case 'stripe':
      return 'Stripe'
    case 'apple':
      return 'App Store'
    case 'revenuecat':
      return 'Abonnement in-app'
    default:
      return provider
  }
}
