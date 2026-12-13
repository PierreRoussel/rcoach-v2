import type { BillingPeriod } from '@/lib/billing/product-ids'
import {
  appleProductIdForBillingPeriod,
  billingPeriodFromAppleProductId,
  readAppleProductIds,
} from '@/lib/billing/product-ids'
import { verifyApplePurchase } from '@/lib/billing/billing-api'
import { getCdvPurchase, type CdvStore } from '@/lib/billing/cdv-purchase'

let storeInitPromise: Promise<CdvStore> | null = null
let pendingAccessToken: string | null = null
let pendingVerification:
  | {
      resolve: () => void
      reject: (error: Error) => void
    }
  | null = null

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
      reject(new Error('Délai dépassé lors de la validation de l’achat App Store.'))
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
      const cdv = getCdvPurchase('Achats in-app App Store indisponibles sur cet appareil.')
      const store = cdv.store
      const productIds = readAppleProductIds()

      store.register({
        id: productIds.monthly,
        type: cdv.ProductType.PAID_SUBSCRIPTION,
        platform: cdv.Platform.APPLE_APPSTORE,
      })
      store.register({
        id: productIds.annual,
        type: cdv.ProductType.PAID_SUBSCRIPTION,
        platform: cdv.Platform.APPLE_APPSTORE,
      })

      store.when().approved(async (transaction) => {
        try {
          const productId = transaction.products[0]?.id
          const billingPeriod = productId
            ? billingPeriodFromAppleProductId(productId)
            : null
          const receiptData = transaction.nativePurchase?.appStoreReceipt
          const signedTransactionInfo = transaction.nativePurchase?.jwsRepresentation

          if (productId && billingPeriod && pendingAccessToken) {
            await verifyApplePurchase(pendingAccessToken, {
              productId,
              transactionId: transaction.transactionId,
              receiptData,
              signedTransactionInfo,
            })
          }

          await transaction.finish()
          settlePendingVerification()
        } catch (error) {
          settlePendingVerification(
            error instanceof Error ? error : new Error('Échec de la vérification App Store.'),
          )
        }
      })

      store.error((error) => {
        console.error('App Store Billing error', error)
        settlePendingVerification(
          error instanceof Error ? error : new Error('Erreur App Store In-App Purchase.'),
        )
      })

      await store.initialize([cdv.Platform.APPLE_APPSTORE])
      await store.ready()
      await store.update()

      return store
    })()
  }

  return storeInitPromise
}

export async function purchaseAppleSubscription(
  accessToken: string,
  billingPeriod: BillingPeriod,
): Promise<void> {
  pendingAccessToken = accessToken
  const store = await getInitializedStore()
  const cdv = getCdvPurchase('Achats in-app App Store indisponibles sur cet appareil.')
  const productId = appleProductIdForBillingPeriod(billingPeriod)
  const product = store.get(productId, cdv.Platform.APPLE_APPSTORE)
  const offer = product?.getOffer(cdv.Platform.APPLE_APPSTORE)

  if (!offer) {
    throw new Error(
      'Offre App Store introuvable. Vérifiez les abonnements dans App Store Connect.',
    )
  }

  const verification = waitForPurchaseVerification()
  await store.order(offer)
  await verification
}

export async function restoreApplePurchases(accessToken: string): Promise<void> {
  pendingAccessToken = accessToken
  const store = await getInitializedStore()
  const verification = waitForPurchaseVerification(20_000)
  await store.restorePurchases()
  await verification
}

export function openAppleSubscriptionManagement(): void {
  const url = 'https://apps.apple.com/account/subscriptions'
  window.open(url, '_blank', 'noopener,noreferrer')
}
