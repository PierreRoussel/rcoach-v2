import { billingPeriodFromPlayProductId } from '@/lib/billing/product-ids'

export type PlayTransaction = {
  products: Array<{ id: string }>
  nativePurchase?: { purchaseToken?: string }
  finish(): Promise<void>
}

/**
 * Vérifie l'achat côté serveur puis clôt la transaction. Sans session ou sans token
 * exploitable, rien n'est clos (`false`) : Google Play représente l'achat plus tard.
 * Une vérification refusée ou en échec lève l'erreur, sans clore non plus.
 */
export async function verifyAndFinishPlayTransaction(
  transaction: PlayTransaction,
  accessToken: string | null,
  verify: (
    accessToken: string,
    input: { productId: string; purchaseToken: string },
  ) => Promise<void>,
): Promise<boolean> {
  const productId = transaction.products.find((product) =>
    billingPeriodFromPlayProductId(product.id),
  )?.id
  const purchaseToken = transaction.nativePurchase?.purchaseToken

  if (!accessToken || !productId || !purchaseToken) {
    return false
  }

  await verify(accessToken, { productId, purchaseToken })
  try {
    await transaction.finish()
  } catch (error) {
    // Premium est déjà actif et confirmé côté serveur : la clôture sera retentée.
    console.error('Play Billing finish failed', error)
  }
  return true
}

const RESYNC_WINDOW_MS = 24 * 60 * 60 * 1000

/** Abonnement Play dont l'échéance est proche ou passée : à revérifier au démarrage. */
export function shouldResyncPlaySubscription(
  subscription: { provider: string; current_period_end: string | null } | null | undefined,
  now = Date.now(),
): boolean {
  if (subscription?.provider !== 'play') {
    return false
  }
  const end = Date.parse(subscription.current_period_end ?? '')
  return !Number.isFinite(end) || end <= now + RESYNC_WINDOW_MS
}
