/**
 * Suppression de compte côté serveur (SPEC-RGPD-005) : avant `delete_my_account()`
 * (cascade SQL sur `auth.users`), résilie l'abonnement Stripe et liste les fichiers
 * personnels du stockage, qui ne sont pas couverts par la cascade.
 */

/** Buckets de fichiers strictement personnels (les médias de catalogue partagés restent). */
export const PERSONAL_STORAGE_BUCKETS = ['avatars', 'feed-photos'] as const

export type DeletionSubscription = {
  status: string
  provider: string
  provider_ref: string | null
}

export type AccountDeletionDeps = {
  fetchSubscription: (userId: string) => Promise<DeletionSubscription | null>
  /** Référence Stripe de l'abonnement Coach Pro, distinct du Premium. */
  fetchCoachProviderRef?: (userId: string) => Promise<string | null>
  /** Abonnements Stripe encore facturables derrière `provider_ref`. */
  listStripeSubscriptions: (providerRef: string) => Promise<string[]>
  /** Résiliation en fin de période (réversible) : `false` l'annule. */
  setStripeCancelAtPeriodEnd: (subscriptionId: string, cancelAtPeriodEnd: boolean) => Promise<void>
  /** Résiliation immédiate, une fois le compte supprimé. */
  cancelStripeSubscriptionNow: (subscriptionId: string) => Promise<boolean>
  listPersonalStorageFileIds: (userId: string) => Promise<string[]>
  deleteStorageFile: (fileId: string) => Promise<void>
  /** Appelle `delete_my_account` avec le jeton de l'utilisateur. */
  deleteAccount: () => Promise<void>
  log?: (message: string) => void
}

export type AccountDeletionResult = {
  stripeSubscriptionsCanceled: number
  storageFilesDeleted: number
  storageFilesFailed: number
}

export type AccountDeletionErrorCode = 'stripe_cancel_failed' | 'account_delete_failed'

export class AccountDeletionError extends Error {
  readonly code: AccountDeletionErrorCode
  /** Résiliation Stripe restée programmée en fin de période (compte non supprimé). */
  readonly subscriptionCancelScheduled: boolean

  constructor(
    code: AccountDeletionErrorCode,
    message: string,
    subscriptionCancelScheduled = false,
  ) {
    super(message)
    this.name = 'AccountDeletionError'
    this.code = code
    this.subscriptionCancelScheduled = subscriptionCancelScheduled
  }
}

export const STRIPE_CANCEL_FAILED_MESSAGE =
  'Impossible de résilier votre abonnement Premium. Votre compte n’a pas été supprimé : réessayez ou contactez le support.'

export const ACCOUNT_DELETE_FAILED_MESSAGE =
  'Votre compte n’a pas été supprimé et votre abonnement Premium est inchangé. Réessayez ou contactez le support.'

export const ACCOUNT_DELETE_FAILED_CANCEL_SCHEDULED_MESSAGE =
  'Votre compte n’a pas été supprimé. Votre abonnement Premium ne sera pas renouvelé : il reste actif jusqu’à la fin de la période payée. Réessayez ou contactez le support.'

export function shouldCancelStripeBeforeDeletion(
  subscription: DeletionSubscription | null,
): subscription is DeletionSubscription & { provider_ref: string } {
  return Boolean(
    subscription &&
      subscription.provider === 'stripe' &&
      subscription.provider_ref &&
      subscription.status !== 'canceled',
  )
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Ordre (revue D1) : on ne supprime jamais un compte qui pourrait encore être
 * renouvelé, et on ne résilie immédiatement qu'après la suppression réussie.
 * 1. Stripe : résiliation programmée en fin de période (réversible).
 * 2. Fichiers personnels listés avant la cascade.
 * 3. `delete_my_account`. En cas d'échec, la résiliation programmée est annulée.
 * 4. Stripe : résiliation immédiate, puis fichiers du stockage, au mieux.
 */
export async function runAccountDeletion(
  userId: string,
  deps: AccountDeletionDeps,
): Promise<AccountDeletionResult> {
  const log = deps.log ?? (() => {})

  // 1. Facturation : plus de renouvellement avant de toucher au compte.
  const scheduled: string[] = []
  const subscription = await deps.fetchSubscription(userId)
  const coachProviderRef = (await deps.fetchCoachProviderRef?.(userId)) ?? null
  const providerRefs = [
    shouldCancelStripeBeforeDeletion(subscription) ? subscription.provider_ref : null,
    coachProviderRef,
  ].filter((ref): ref is string => Boolean(ref))
  if (providerRefs.length > 0) {
    try {
      for (const providerRef of providerRefs) {
        for (const subscriptionId of await deps.listStripeSubscriptions(providerRef)) {
          if (scheduled.includes(subscriptionId)) continue
          await deps.setStripeCancelAtPeriodEnd(subscriptionId, true)
          scheduled.push(subscriptionId)
        }
      }
    } catch (error) {
      log(`stripe schedule cancel failed: ${errorMessage(error)}`)
      const restored = await restoreSubscriptions(scheduled, deps, log)
      throw new AccountDeletionError(
        'stripe_cancel_failed',
        STRIPE_CANCEL_FAILED_MESSAGE,
        !restored,
      )
    }
  }

  // 2. Liste des fichiers avant la cascade (`uploaded_by_user_id` est perdu ensuite).
  let fileIds: string[] = []
  try {
    fileIds = await deps.listPersonalStorageFileIds(userId)
  } catch (error) {
    log(`storage listing failed: ${errorMessage(error)}`)
  }

  // 3. Suppression du compte et des données (cascade SQL).
  try {
    await deps.deleteAccount()
  } catch (error) {
    log(`delete_my_account failed: ${errorMessage(error)}`)
    if (scheduled.length === 0) {
      throw error
    }
    const restored = await restoreSubscriptions(scheduled, deps, log)
    throw new AccountDeletionError(
      'account_delete_failed',
      restored ? ACCOUNT_DELETE_FAILED_MESSAGE : ACCOUNT_DELETE_FAILED_CANCEL_SCHEDULED_MESSAGE,
      !restored,
    )
  }

  // 4a. Stripe : le compte n'existe plus, résiliation immédiate. Un échec n'est pas
  // bloquant : la résiliation en fin de période reste programmée.
  let stripeSubscriptionsCanceled = 0
  for (const subscriptionId of scheduled) {
    try {
      if (await deps.cancelStripeSubscriptionNow(subscriptionId)) {
        stripeSubscriptionsCanceled += 1
      }
    } catch (error) {
      log(`stripe cancel now failed ${subscriptionId} (fin de période programmée): ${errorMessage(error)}`)
    }
  }

  // 4b. Fichiers : au mieux, le compte est déjà supprimé.
  let storageFilesDeleted = 0
  let storageFilesFailed = 0
  for (const fileId of fileIds) {
    try {
      await deps.deleteStorageFile(fileId)
      storageFilesDeleted += 1
    } catch (error) {
      storageFilesFailed += 1
      log(`storage delete failed ${fileId}: ${errorMessage(error)}`)
    }
  }

  return { stripeSubscriptionsCanceled, storageFilesDeleted, storageFilesFailed }
}

/** Annule les résiliations programmées. `true` si toutes ont été annulées. */
async function restoreSubscriptions(
  subscriptionIds: string[],
  deps: AccountDeletionDeps,
  log: (message: string) => void,
): Promise<boolean> {
  let restored = true
  for (const subscriptionId of subscriptionIds) {
    try {
      await deps.setStripeCancelAtPeriodEnd(subscriptionId, false)
    } catch (error) {
      restored = false
      log(`stripe restore failed ${subscriptionId}: ${errorMessage(error)}`)
    }
  }
  return restored
}
