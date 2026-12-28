/**
 * POST /play-sync-subscriptions — cron trigger Hasura (nhost/metadata/cron_triggers.yaml).
 * Revérifie auprès de Google les abonnements Play proches de l'échéance ou récemment expirés.
 * Authentifié par l'en-tête nhost-webhook-secret ; rejouable sans effet de bord.
 */
import {
  acknowledgePlaySubscription,
  fetchPlaySubscription,
  getGoogleAccessToken,
} from '../_billing/google-play.ts'
import {
  listPlaySubscriptionsToSync,
  updatePlaySubscriptionIfUnchanged,
} from '../_billing/play-subscription.ts'
import { syncPlaySubscriptions } from '../_billing/play-sync.ts'
import { isValidWebhookSecret } from '../_coach/event-email.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
}

export default async function playSyncSubscriptions(req: FunctionRequest, res: FunctionResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  if (!isValidWebhookSecret(req.headers['nhost-webhook-secret'], process.env.NHOST_WEBHOOK_SECRET)) {
    res.status(401).json({ error: 'Unauthorized.' })
    return
  }

  try {
    const result = await syncPlaySubscriptions({
      listRows: listPlaySubscriptionsToSync,
      authenticate: getGoogleAccessToken,
      fetchPurchase: fetchPlaySubscription,
      acknowledge: acknowledgePlaySubscription,
      update: updatePlaySubscriptionIfUnchanged,
      log: (message, error) => console.error(`[play-sync-subscriptions] ${message}`, error ?? ''),
    })
    res.status(200).json({ ok: true, ...result })
  } catch (error) {
    console.error('[play-sync-subscriptions] failed', error)
    // 500 : Hasura rejoue une fois, puis le passage suivant reprend. Aucun abonnement modifié.
    res.status(500).json({ error: 'Synchronisation Google Play impossible.' })
  }
}
