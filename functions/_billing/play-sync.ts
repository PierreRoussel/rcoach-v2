/** Resynchronisation des abonnements Google Play (cron `play_sync_subscriptions`). */
import {
  isPlayAcknowledgementPending,
  resolvePlayEntitlement,
  type PlaySubscriptionPurchase,
} from './play-entitlement.ts'
import type { PlaySubscriptionPatch, PlaySubscriptionRow } from './play-subscription.ts'

export const PLAY_SYNC_BATCH = 40
const CONCURRENCY = 8
/** Au-delà, on ne démarre plus de vérification : le reste passe au cron suivant. */
const TIME_BUDGET_MS = 20_000

export type PlaySyncDeps = {
  listRows: (limit: number, now: number) => Promise<PlaySubscriptionRow[]>
  /** Échoue si Google est injoignable ou mal configuré : rien n'est alors modifié. */
  authenticate: () => Promise<unknown>
  fetchPurchase: (purchaseToken: string) => Promise<PlaySubscriptionPurchase>
  acknowledge: (input: { productId: string; purchaseToken: string }) => Promise<void>
  update: (row: PlaySubscriptionRow, patch: PlaySubscriptionPatch) => Promise<boolean>
  now?: () => number
  log?: (message: string, error?: unknown) => void
}

export type PlaySyncResult = {
  checked: number
  premium: number
  ended: number
  failed: number
}

export async function syncPlaySubscriptions(deps: PlaySyncDeps): Promise<PlaySyncResult> {
  const now = deps.now ?? Date.now
  const startedAt = now()
  const result: PlaySyncResult = { checked: 0, premium: 0, ended: 0, failed: 0 }
  const rows = await deps.listRows(PLAY_SYNC_BATCH, startedAt)
  if (rows.length === 0) return result
  await deps.authenticate()

  const queue = [...rows]
  const worker = async () => {
    while (queue.length > 0 && now() - startedAt < TIME_BUDGET_MS) {
      const row = queue.shift()!
      result.checked += 1
      try {
        const outcome = await syncRow(row, deps, now())
        result[outcome] += 1
      } catch (error) {
        // Réseau, quota, token refusé, base : l'abonnement enregistré n'est jamais retiré ici.
        result.failed += 1
        deps.log?.('verification failed', error)
        await touch(row, deps, now()).catch((touchError) => deps.log?.('touch failed', touchError))
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, rows.length) }, worker))
  return result
}

/** Repousse la ligne en fin de file, sans toucher aux droits. */
function touch(row: PlaySubscriptionRow, deps: PlaySyncDeps, now: number) {
  return deps.update(row, { updated_at: new Date(now).toISOString() })
}

async function syncRow(
  row: PlaySubscriptionRow,
  deps: PlaySyncDeps,
  now: number,
): Promise<'premium' | 'ended' | 'failed'> {
  const purchase = await deps.fetchPurchase(row.provider_ref)
  const entitlement = resolvePlayEntitlement(purchase, now)
  const updatedAt = new Date(now).toISOString()

  if (entitlement.kind === 'premium') {
    await deps.update(row, {
      tier: 'premium',
      status: entitlement.status,
      billing_period: entitlement.billingPeriod,
      current_period_end: entitlement.currentPeriodEnd,
      updated_at: updatedAt,
    })
    if (isPlayAcknowledgementPending(purchase)) {
      await deps
        .acknowledge({ productId: entitlement.productId, purchaseToken: row.provider_ref })
        .catch((error) => deps.log?.('acknowledge failed', error))
    }
    return 'premium'
  }

  if (entitlement.kind === 'inactive' && entitlement.endedAt) {
    await deps.update(row, {
      tier: 'free',
      status: 'canceled',
      current_period_end: entitlement.endedAt,
      updated_at: updatedAt,
    })
    return 'ended'
  }

  deps.log?.(`unusable Google answer: ${purchase.subscriptionState ?? 'no state'}`)
  await touch(row, deps, now)
  return 'failed'
}
