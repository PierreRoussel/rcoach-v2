import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import { readStripePeriodEnd } from './stripe-period.ts'
import {
  billingPeriodFromStripeInterval,
  mapStripeSubscriptionStatus,
  type StripeSubscription,
} from './stripe.ts'
import type { BillingPeriod } from './subscription.ts'

/** Valeur de `metadata.product` : sépare Coach Pro du Premium athlète dans le webhook. */
export const COACH_PRO_PRODUCT = 'coach_pro'

export type CoachSubscriptionRow = {
  user_id: string
  status: 'active' | 'trialing' | 'past_due' | 'canceled'
  billing_period: BillingPeriod | null
  current_period_end: string | null
  stripe_subscription_id: string
}

export function readCoachProPriceId(
  billingPeriod: BillingPeriod,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const value = (
    billingPeriod === 'annual'
      ? env.STRIPE_PRICE_COACH_PRO_ANNUAL
      : env.STRIPE_PRICE_COACH_PRO_MONTHLY
  )?.trim()
  if (!value) {
    throw new Error(`Missing Stripe Coach Pro price for ${billingPeriod}.`)
  }
  return value
}

export function isCoachProSubscription(
  subscription: Pick<StripeSubscription, 'metadata'>,
): boolean {
  return subscription.metadata?.product === COACH_PRO_PRODUCT
}

export function toCoachSubscriptionRow(
  userId: string,
  subscription: StripeSubscription,
): CoachSubscriptionRow {
  // `incomplete` = premier paiement non abouti : ne doit jamais ouvrir Pro.
  const status =
    subscription.status === 'incomplete' || subscription.status === 'paused'
      ? 'past_due'
      : mapStripeSubscriptionStatus(subscription.status)

  return {
    user_id: userId,
    status,
    billing_period: billingPeriodFromStripeInterval(
      subscription.items?.data?.[0]?.price?.recurring?.interval,
    ),
    current_period_end: readStripePeriodEnd(subscription),
    stripe_subscription_id: subscription.id,
  }
}

/** Un événement tardif sur un ancien abonnement ne doit pas écraser le nouveau. */
export function shouldReplaceCoachSubscription(
  existing: CoachSubscriptionRow | null,
  next: CoachSubscriptionRow,
): boolean {
  if (!existing || existing.stripe_subscription_id === next.stripe_subscription_id) {
    return true
  }
  return next.status === 'active' || next.status === 'trialing'
}

export async function fetchCoachSubscription(
  userId: string,
): Promise<CoachSubscriptionRow | null> {
  const data = await graphqlAdminRequest<{
    coach_subscriptions_by_pk: CoachSubscriptionRow | null
  }>(
    `query CoachSubscription($userId: uuid!) {
      coach_subscriptions_by_pk(user_id: $userId) {
        user_id
        status
        billing_period
        current_period_end
        stripe_subscription_id
      }
    }`,
    { userId },
  )
  return data.coach_subscriptions_by_pk
}

export async function applyCoachSubscription(
  userId: string,
  subscription: StripeSubscription,
): Promise<void> {
  const next = toCoachSubscriptionRow(userId, subscription)
  if (!shouldReplaceCoachSubscription(await fetchCoachSubscription(userId), next)) {
    return
  }

  await graphqlAdminRequest(
    `mutation ApplyCoachSubscription($object: coach_subscriptions_insert_input!) {
      insert_coach_subscriptions_one(
        object: $object
        on_conflict: {
          constraint: coach_subscriptions_pkey
          update_columns: [
            status
            billing_period
            current_period_end
            stripe_subscription_id
            updated_at
          ]
        }
      ) {
        user_id
      }
    }`,
    { object: { ...next, updated_at: new Date().toISOString() } },
  )
}
