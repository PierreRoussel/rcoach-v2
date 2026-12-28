import {
  AccountDeletionError,
  runAccountDeletion,
} from '../_account/account-deletion.ts'
import { deleteStorageFile, listPersonalStorageFileIds } from '../_account/storage.ts'
import { readBearerToken, readUserIdFromAccessToken } from '../_billing/auth.ts'
import { fetchCoachSubscription } from '../_billing/coach-subscription.ts'
import {
  cancelStripeSubscriptionNow,
  listCancellableStripeSubscriptionIds,
  setStripeCancelAtPeriodEnd,
} from '../_billing/stripe.ts'
import { fetchSubscriptionByUserId } from '../_billing/subscription.ts'
import { graphqlUserRequest } from '../_exercise/hasura.ts'
import { applyFunctionCors, handleFunctionCorsPreflight } from '../_shared/cors.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
  set?: (header: string, value: string) => FunctionResponse
  setHeader?: (header: string, value: string) => FunctionResponse
  send?: (body?: string) => void
  end?: () => void
}

const DELETE_MY_ACCOUNT = `mutation DeleteMyAccount { delete_my_account { value } }`

/**
 * Suppression de compte complète : programme la résiliation Stripe, supprime le
 * compte (cascade SQL via `delete_my_account`, jeton de l'utilisateur), résilie
 * Stripe immédiatement puis supprime les fichiers personnels (avatars, photos du fil).
 */
export default async function accountDelete(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) {
    return
  }

  applyFunctionCors(req, res)

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const accessToken = readBearerToken(req.headers)
  if (!accessToken) {
    res.status(401).json({ error: 'Unauthorized.' })
    return
  }

  const userId = await readUserIdFromAccessToken(accessToken)
  if (!userId) {
    res.status(401).json({ error: 'Invalid session.' })
    return
  }

  try {
    const result = await runAccountDeletion(userId, {
      fetchSubscription: fetchSubscriptionByUserId,
      fetchCoachProviderRef: async (id) =>
        (await fetchCoachSubscription(id))?.stripe_subscription_id ?? null,
      listStripeSubscriptions: listCancellableStripeSubscriptionIds,
      setStripeCancelAtPeriodEnd,
      cancelStripeSubscriptionNow,
      listPersonalStorageFileIds,
      deleteStorageFile,
      deleteAccount: async () => {
        await graphqlUserRequest(DELETE_MY_ACCOUNT, accessToken)
      },
      log: (message) => console.error(`[account-delete] ${message}`),
    })

    res.status(200).json({ deleted: true, ...result })
  } catch (error) {
    if (error instanceof AccountDeletionError) {
      res.status(error.code === 'stripe_cancel_failed' ? 502 : 500).json({
        error: error.message,
        code: error.code,
        subscriptionCancelScheduled: error.subscriptionCancelScheduled,
      })
      return
    }

    res.status(500).json({
      error: 'Impossible de supprimer le compte. Réessayez ou contactez le support.',
    })
  }
}
