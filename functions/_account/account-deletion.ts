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
  cancelStripeSubscriptions: (providerRef: string) => Promise<number>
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

export class AccountDeletionError extends Error {
  readonly code: 'stripe_cancel_failed'

  constructor(code: 'stripe_cancel_failed', message: string) {
    super(message)
    this.name = 'AccountDeletionError'
    this.code = code
  }
}

export const STRIPE_CANCEL_FAILED_MESSAGE =
  'Impossible de résilier votre abonnement Premium. Votre compte n’a pas été supprimé : réessayez ou contactez le support.'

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

export async function runAccountDeletion(
  userId: string,
  deps: AccountDeletionDeps,
): Promise<AccountDeletionResult> {
  const log = deps.log ?? (() => {})

  // 1. Facturation : on ne supprime jamais un compte qui continuerait d'être prélevé.
  let stripeSubscriptionsCanceled = 0
  const subscription = await deps.fetchSubscription(userId)
  if (shouldCancelStripeBeforeDeletion(subscription)) {
    try {
      stripeSubscriptionsCanceled = await deps.cancelStripeSubscriptions(
        subscription.provider_ref,
      )
    } catch (error) {
      log(`stripe cancel failed: ${error instanceof Error ? error.message : String(error)}`)
      throw new AccountDeletionError('stripe_cancel_failed', STRIPE_CANCEL_FAILED_MESSAGE)
    }
  }

  // 2. Liste des fichiers avant la cascade (`uploaded_by_user_id` est perdu ensuite).
  let fileIds: string[] = []
  try {
    fileIds = await deps.listPersonalStorageFileIds(userId)
  } catch (error) {
    log(`storage listing failed: ${error instanceof Error ? error.message : String(error)}`)
  }

  // 3. Suppression du compte et des données (cascade SQL).
  await deps.deleteAccount()

  // 4. Fichiers : au mieux, le compte est déjà supprimé.
  let storageFilesDeleted = 0
  let storageFilesFailed = 0
  for (const fileId of fileIds) {
    try {
      await deps.deleteStorageFile(fileId)
      storageFilesDeleted += 1
    } catch (error) {
      storageFilesFailed += 1
      log(`storage delete failed ${fileId}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return { stripeSubscriptionsCanceled, storageFilesDeleted, storageFilesFailed }
}
