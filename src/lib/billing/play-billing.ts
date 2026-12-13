import type { BillingPeriod } from '@/lib/billing/product-ids'
import {
  billingPeriodFromPlayProductId,
  playProductIdForBillingPeriod,
  readPlayProductIds,
} from '@/lib/billing/product-ids'
import { verifyPlayPurchase } from '@/lib/billing/billing-api'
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
      const cdv = getCdvPurchase('Google Play Billing indisponible sur cet appareil.')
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
          const productId = transaction.products[0]?.id
          const purchaseToken = transaction.nativePurchase?.purchaseToken
          const billingPeriod = productId
            ? billingPeriodFromPlayProductId(productId)
            : null

          if (productId && purchaseToken && billingPeriod && pendingAccessToken) {
            await verifyPlayPurchase(pendingAccessToken, {
              productId,
              purchaseToken,
            })
          }

          await transaction.finish()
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
    })()
  }

  return storeInitPromise
}

export async function purchasePlaySubscription(
  accessToken: string,
  billingPeriod: BillingPeriod,
): Promise<void> {
  pendingAccessToken = accessToken
  const store = await getInitializedStore()
  const cdv = getCdvPurchase('Google Play Billing indisponible sur cet appareil.')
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
  const verification = waitForPurchaseVerification(8_000)
  await store.update()
  await verification
}

export function openPlaySubscriptionManagement(): void {
  const url = 'https://play.google.com/store/account/subscriptions'
  window.open(url, '_blank', 'noopener,noreferrer')
}
