import type { NhostClient } from '@nhost/nhost-js'

import type { Subscription } from '@/lib/graphql/operations'
import { DELETE_MY_ACCOUNT } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { NhostFunctionError, postNhostFunction } from '@/lib/nhost/function-request'

/**
 * Avertissement à afficher avant la confirmation :
 * - `play` : RCoach ne peut pas résilier un abonnement Google Play, l'utilisateur doit le faire ;
 * - `stripe` : l'abonnement web est résilié automatiquement par la suppression.
 */
export type AccountDeletionBillingNotice = 'play' | 'stripe' | null

export function accountDeletionBillingNotice(
  subscription: Pick<Subscription, 'provider' | 'status'> | null | undefined,
): AccountDeletionBillingNotice {
  if (!subscription || subscription.status === 'canceled') {
    return null
  }

  if (subscription.provider === 'play') {
    return 'play'
  }

  if (subscription.provider === 'stripe') {
    return 'stripe'
  }

  return null
}

/** Function `account-delete` pas encore déployée : on retombe sur la mutation SQL seule. */
export function isAccountDeleteFunctionUnavailable(error: unknown): boolean {
  if (error instanceof NhostFunctionError) {
    return error.status === 404
  }

  return error instanceof Error && error.message === 'Configuration Nhost Functions indisponible.'
}

async function deleteViaGraphql(nhost: NhostClient) {
  const data = await graphqlRequest<{ delete_my_account: { value: string } }>(
    nhost,
    DELETE_MY_ACCOUNT,
  )
  return data.delete_my_account.value
}

/**
 * Supprime le compte via la function `account-delete` (résiliation Stripe,
 * cascade SQL, fichiers du stockage), avec repli sur la mutation seule.
 */
export async function deleteMyAccount(nhost: NhostClient) {
  // Jeton frais : après un long passage en arrière-plan (Android), l'ancien est
  // expiré et la function répondrait 401 (revue D2).
  const session = (await nhost.refreshSession(60).catch(() => null)) ?? nhost.getUserSession()
  const accessToken = session?.accessToken
  if (!accessToken) {
    throw new Error('Session expirée. Reconnectez-vous.')
  }

  try {
    await postNhostFunction<{ deleted: true }>(accessToken, 'account-delete')
    return session.user?.id ?? ''
  } catch (error) {
    if (isAccountDeleteFunctionUnavailable(error)) {
      return deleteViaGraphql(nhost)
    }
    throw error
  }
}
