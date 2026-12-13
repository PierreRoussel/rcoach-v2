export type CdvPlatform = 'google_play' | 'ios-appstore'

export type CdvStore = {
  ready(): Promise<void>
  register(product: CdvProductDefinition): void
  initialize(platforms: CdvPlatform[]): Promise<void>
  get(productId: string, platform: CdvPlatform): CdvProduct | undefined
  order(offer: CdvOffer): Promise<void>
  update(): Promise<void>
  restorePurchases(): Promise<unknown>
  when(): CdvStoreWhen
  error(callback: (error: unknown) => void): void
}

export type CdvProduct = {
  id: string
  offers: CdvOffer[]
  getOffer(platform?: CdvPlatform): CdvOffer | undefined
}

export type CdvOffer = {
  id: string
  pricingPhases?: Array<{ price?: string }>
}

export type CdvProductDefinition = {
  id: string
  type: string
  platform: CdvPlatform
}

export type CdvTransaction = {
  products: Array<{ id: string }>
  purchaseId?: string
  transactionId?: string
  nativePurchase?: {
    purchaseToken?: string
    appStoreReceipt?: string
    jwsRepresentation?: string
  }
  finish(): Promise<void>
  verify(): Promise<void>
}

export type CdvReceipt = {
  finish(): Promise<void>
}

export type CdvStoreWhen = {
  productUpdated(callback: (product: CdvProduct) => void): CdvStoreWhen
  approved(callback: (transaction: CdvTransaction) => void): CdvStoreWhen
  verified(callback: (receipt: CdvReceipt) => void): CdvStoreWhen
}

export type CdvPurchaseNamespace = {
  Platform: {
    GOOGLE_PLAY: 'google_play'
    APPLE_APPSTORE: 'ios-appstore'
  }
  ProductType: { PAID_SUBSCRIPTION: string }
  store: CdvStore
}

declare global {
  interface Window {
    CdvPurchase?: CdvPurchaseNamespace
  }
}

export function getCdvPurchase(missingMessage: string): CdvPurchaseNamespace {
  const cdv = window.CdvPurchase
  if (!cdv?.store) {
    throw new Error(missingMessage)
  }

  return cdv
}
