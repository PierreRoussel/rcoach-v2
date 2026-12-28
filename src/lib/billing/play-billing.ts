import type { BillingPeriod } from '@/lib/billing/product-ids'
import {
  playProductIdForBillingPeriod,
  readPlayProductIds,
} from '@/lib/billing/product-ids'
import { verifyPlayPurchase } from '@/lib/billing/billing-api'
import {
  verifyAndFinishPlayTransaction,
  type PlayTransaction,
} from '@/lib/billing/play-transaction'

type CdvStore = {
  ready(): Promise<void>
  register(product: CdvProductDefinition): void
  initialize(platforms: CdvPlatform[]): Promise<void>
  get(productId: string, platform: CdvPlatform): CdvProduct | undefined
  order(offer: CdvOffer): Promise<void>
  update(): Promise<void>
  restorePurchases(): Promise<{ message?: string } | undefined>
  readonly localTransactions: CdvTransaction[]
  when(): CdvStoreWhen
  error(callback: (error: unknown) => void): void
}

type CdvProduct = {
  id: string
  offers: CdvOffer[]
  getOffer(platform?: CdvPlatform): CdvOffer | undefined
}

type CdvOffer = {
  id: string
  pricingPhases?: Array<{ price?: string }>
}

type CdvProductDefinition = {
  id: string
  type: string
  platform: CdvPlatform
}

type CdvPlatform = 'google_play'
type CdvTransaction = PlayTransaction & {
  purchaseId?: string
  transactionId?: string
  isPending?: boolean
  verify(): Promise<void>
}

type CdvReceipt = {
  finish(): Promise<void>
}

type CdvStoreWhen = {
  productUpdated(callback: (product: CdvProduct) => void): CdvStoreWhen
  approved(callback: (transaction: CdvTransaction) => void): CdvStoreWhen
  verified(callback: (receipt: CdvReceipt) => void): CdvStoreWhen
}

type CdvPurchaseNamespace = {
  Platform: { GOOGLE_PLAY: CdvPlatform }
  ProductType: { PAID_SUBSCRIPTION: string }
  store: CdvStore
}

declare global {
  interface Window {
    CdvPurchase?: CdvPurchaseNamespace
  }
}

let storeInitPromise: Promise<CdvStore> | null = null
let pendingAccessToken: string | null = null
let pendingVerification:
  | {
      resolve: () => void
      reject: (error: Error) => void
    }
  | null = null

function getCdvPurchase(): CdvPurchaseNamespace {
  const cdv = window.CdvPurchase
  if (!cdv?.store) {
    throw new Error('Google Play Billing indisponible sur cet appareil.')
  }

  return cdv
}

function settlePendingVerification(error?: Error) {
  if (!pendingVerification) {
    return
  }

  if (error) {
    pendingVerification.reject(error)
  } else {
    pendingVerification.resolve()
  }

  pendingVerification = null
}

function waitForPurchaseVerification(timeoutMs = 120_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      pendingVerification = null
      reject(new Error('Délai dépassé lors de la validation de l’achat.'))
    }, timeoutMs)

    pendingVerification = {
      resolve: () => {
        window.clearTimeout(timeoutId)
        resolve()
      },
      reject: (error) => {
        window.clearTimeout(timeoutId)
        reject(error)
      },
    }
  })
}

async function getInitializedStore(): Promise<CdvStore> {
  if (!storeInitPromise) {
    storeInitPromise = (async () => {
      const cdv = getCdvPurchase()
      const store = cdv.store
      const productIds = readPlayProductIds()

      store.register({
        id: productIds.monthly,
        type: cdv.ProductType.PAID_SUBSCRIPTION,
        platform: cdv.Platform.GOOGLE_PLAY,
      })
      store.register({
        id: productIds.annual,
        type: cdv.ProductType.PAID_SUBSCRIPTION,
        platform: cdv.Platform.GOOGLE_PLAY,
      })

      store.when().approved(async (transaction) => {
        try {
          const verified = await verifyAndFinishPlayTransaction(
            transaction,
            pendingAccessToken,
            verifyPlayPurchase,
          )
          if (!verified) {
            return
          }
          settlePendingVerification()
        } catch (error) {
          settlePendingVerification(
            error instanceof Error ? error : new Error('Échec de la vérification Google Play.'),
          )
        }
      })

      store.error((error) => {
        console.error('Play Billing error', error)
        settlePendingVerification(
          error instanceof Error ? error : new Error('Erreur Google Play Billing.'),
        )
      })

      await store.initialize([cdv.Platform.GOOGLE_PLAY])
      await store.ready()
      await store.update()

      return store
    })().catch((error: unknown) => {
      storeInitPromise = null
      throw error
    })
  }

  return storeInitPromise
}

export async function purchasePlaySubscription(
  accessToken: string,
  billingPeriod: BillingPeriod,
): Promise<void> {
  pendingAccessToken = accessToken
  const store = await getInitializedStore()
  const cdv = getCdvPurchase()
  const productId = playProductIdForBillingPeriod(billingPeriod)
  const product = store.get(productId, cdv.Platform.GOOGLE_PLAY)
  const offer = product?.getOffer(cdv.Platform.GOOGLE_PLAY)

  if (!offer) {
    throw new Error('Offre Google Play introuvable. Vérifiez la configuration Play Console.')
  }

  const verification = waitForPurchaseVerification()
  await store.order(offer)
  await verification
}

export async function restorePlayPurchases(accessToken: string): Promise<void> {
  pendingAccessToken = accessToken
  const store = await getInitializedStore()
  // `store.update()` est ignoré dans les 10 minutes suivant l'initialisation : on relit
  // directement les achats de l'appareil.
  const restoreError = await store.restorePurchases()
  if (restoreError) {
    throw new Error('Impossible de lire vos achats Google Play. Réessayez.')
  }

  let restored = false
  let failure: unknown = null
  for (const transaction of store.localTransactions) {
    if (transaction.isPending) {
      continue
    }
    try {
      restored =
        (await verifyAndFinishPlayTransaction(transaction, accessToken, verifyPlayPurchase)) ||
        restored
    } catch (error) {
      failure = error
    }
  }

  if (restored) {
    return
  }
  throw failure instanceof Error
    ? failure
    : new Error('Aucun abonnement Google Play à restaurer sur cet appareil.')
}

export const PLAY_SUBSCRIPTIONS_URL = 'https://play.google.com/store/account/subscriptions'

export function openPlaySubscriptionManagement(): void {
  window.open(PLAY_SUBSCRIPTIONS_URL, '_blank', 'noopener,noreferrer')
}
