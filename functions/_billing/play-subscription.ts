/** Lecture et écriture des abonnements Google Play (secret admin). */
import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import type { BillingPeriod } from './subscription.ts'

export type PlaySubscriptionInput = {
  userId: string
  status: 'active' | 'trialing'
  billingPeriod: BillingPeriod
  currentPeriodEnd: string
  purchaseToken: string
  linkedPurchaseToken: string | null
}

export type PlaySubscriptionRow = {
  user_id: string
  provider_ref: string
  current_period_end: string | null
}

export type PlaySubscriptionPatch = {
  tier?: 'free' | 'premium'
  status?: 'active' | 'trialing' | 'canceled'
  billing_period?: BillingPeriod
  current_period_end?: string
  updated_at: string
}

/** `false` si le token (ou celui qu'il remplace) est lié à un autre compte. */
export async function applyPlaySubscription(input: PlaySubscriptionInput): Promise<boolean> {
  const data = await graphqlAdminRequest<{ apply_play_subscription: Array<{ id: string }> }>(
    `mutation ApplyPlaySubscription(
      $userId: uuid!
      $status: String!
      $billingPeriod: String!
      $currentPeriodEnd: timestamptz!
      $purchaseToken: String!
      $linkedPurchaseToken: String
    ) {
      apply_play_subscription(
        args: {
          p_user_id: $userId
          p_tier: "premium"
          p_status: $status
          p_billing_period: $billingPeriod
          p_current_period_end: $currentPeriodEnd
          p_purchase_token: $purchaseToken
          p_linked_purchase_token: $linkedPurchaseToken
        }
      ) { id }
    }`,
    { ...input },
  )
  return data.apply_play_subscription.length > 0
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Bornes de sélection. Une pause Google dure jusqu'à 3 mois et le même token peut alors
 * redevenir actif : on revérifie jusqu'à 100 jours, une fois par jour après les 3 premiers.
 */
export function playSyncBounds(now: number) {
  const iso = (ms: number) => new Date(ms).toISOString()
  return {
    soon: iso(now + DAY_MS),
    recent: iso(now - 3 * DAY_MS),
    oldest: iso(now - 100 * DAY_MS),
    checkedBefore: iso(now - 20 * 60 * 60 * 1000),
  }
}

/** Lot borné : échéances proches ou récentes d'abord, puis les plus anciennes. */
export async function listPlaySubscriptionsToSync(
  limit: number,
  now: number,
): Promise<PlaySubscriptionRow[]> {
  // `updated_at` avance à chaque vérification : le lot tourne, une ligne en erreur ne bloque pas les autres.
  const data = await graphqlAdminRequest<{
    urgent: PlaySubscriptionRow[]
    older: PlaySubscriptionRow[]
  }>(
    `query PlaySubscriptionsToSync(
      $limit: Int!
      $soon: timestamptz!
      $recent: timestamptz!
      $oldest: timestamptz!
      $checkedBefore: timestamptz!
    ) {
      urgent: subscriptions(
        where: {
          provider: { _eq: "play" }
          provider_ref: { _is_null: false }
          current_period_end: { _gt: $recent, _lte: $soon }
        }
        order_by: { updated_at: asc }
        limit: $limit
      ) { user_id provider_ref current_period_end }
      older: subscriptions(
        where: {
          provider: { _eq: "play" }
          provider_ref: { _is_null: false }
          current_period_end: { _gt: $oldest, _lte: $recent }
          updated_at: { _lt: $checkedBefore }
        }
        order_by: { updated_at: asc }
        limit: $limit
      ) { user_id provider_ref current_period_end }
    }`,
    { limit, ...playSyncBounds(now) },
  )
  return [...data.urgent, ...data.older].slice(0, limit)
}

/**
 * N'écrit que si la ligne porte encore ce token : un achat, un changement d'offre ou un
 * passage à Stripe survenu pendant l'appel à Google n'est jamais écrasé.
 */
export async function updatePlaySubscriptionIfUnchanged(
  row: PlaySubscriptionRow,
  patch: PlaySubscriptionPatch,
): Promise<boolean> {
  const data = await graphqlAdminRequest<{
    update_subscriptions: { affected_rows: number } | null
  }>(
    `mutation SyncPlaySubscription(
      $userId: uuid!
      $purchaseToken: String!
      $patch: subscriptions_set_input!
    ) {
      update_subscriptions(
        where: {
          user_id: { _eq: $userId }
          provider: { _eq: "play" }
          provider_ref: { _eq: $purchaseToken }
        }
        _set: $patch
      ) { affected_rows }
    }`,
    { userId: row.user_id, purchaseToken: row.provider_ref, patch },
  )
  return (data.update_subscriptions?.affected_rows ?? 0) > 0
}
