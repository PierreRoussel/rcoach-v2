/** Vérification d'un achat Google Play envoyé par l'app, sans dépendance réseau directe. */
import {
  isPlayAcknowledgementPending,
  playPurchaseHasProduct,
  resolvePlayEntitlement,
  type PlaySubscriptionPurchase,
} from './play-entitlement.ts'
import type { PlaySubscriptionInput } from './play-subscription.ts'

export class PlayPurchaseError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'PlayPurchaseError'
    this.status = status
  }
}

export const PLAY_TOKEN_LINKED_MESSAGE =
  'Cet abonnement Google Play est déjà lié à un autre compte RCoach. Connectez-vous à ce compte pour retrouver Premium, ou contactez le support.'

export type PlayVerifyDeps = {
  fetchPurchase: (purchaseToken: string) => Promise<PlaySubscriptionPurchase>
  acknowledge: (input: { productId: string; purchaseToken: string }) => Promise<void>
  /** `false` si le token est déjà lié à un autre compte. */
  apply: (input: PlaySubscriptionInput) => Promise<boolean>
  now?: () => number
  log?: (message: string, error: unknown) => void
}

export async function verifyPlayPurchaseForUser(
  input: { userId: string; productId: string; purchaseToken: string },
  deps: PlayVerifyDeps,
): Promise<void> {
  const purchase = await deps.fetchPurchase(input.purchaseToken)
  if (!playPurchaseHasProduct(purchase, input.productId)) {
    throw new PlayPurchaseError('Cet achat Google Play ne correspond pas au produit demandé.', 400)
  }

  const entitlement = resolvePlayEntitlement(purchase, deps.now?.())
  if (entitlement.kind === 'pending') {
    throw new PlayPurchaseError(
      'Paiement Google Play en attente. Premium sera activé dès sa confirmation.',
      409,
    )
  }
  if (entitlement.kind === 'inactive') {
    throw new PlayPurchaseError('Abonnement Google Play expiré ou suspendu.', 400)
  }
  if (entitlement.kind === 'unknown') {
    throw new PlayPurchaseError(
      'Réponse Google Play inattendue. Réessayez dans quelques instants.',
      502,
    )
  }

  const applied = await deps.apply({
    userId: input.userId,
    status: entitlement.status,
    billingPeriod: entitlement.billingPeriod,
    currentPeriodEnd: entitlement.currentPeriodEnd,
    purchaseToken: input.purchaseToken,
    linkedPurchaseToken: purchase.linkedPurchaseToken ?? null,
  })
  if (!applied) {
    // Pas d'acknowledge : sans activation sous 3 jours, Google rembourse l'achat.
    throw new PlayPurchaseError(PLAY_TOKEN_LINKED_MESSAGE, 409)
  }

  // Seulement après l'activation. Un échec n'annule pas Premium : l'app clôt aussi la
  // transaction (`finish`), ce qui la confirme auprès de Google.
  if (isPlayAcknowledgementPending(purchase)) {
    const target = { productId: entitlement.productId, purchaseToken: input.purchaseToken }
    try {
      await deps.acknowledge(target).catch(() => deps.acknowledge(target))
    } catch (error) {
      deps.log?.('acknowledge failed', error)
    }
  }
}
