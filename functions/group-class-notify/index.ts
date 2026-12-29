/**
 * POST /group-class-notify — cours collectifs.
 * - event trigger sur group_class_notifications (insert) : envoie ce message ;
 * - tâche planifiée toutes les 15 minutes : rappels, listes d'attente expirées, séances
 *   d'historique des cours terminés, lives oubliés, puis messages en retard.
 * Authentifié par l'en-tête nhost-webhook-secret. Les deux chemins peuvent se croiser : chaque
 * message est réservé en base avant l'envoi.
 */
import { isValidWebhookSecret } from '../_coach/event-email.ts'
import { readInviteEmailConfig } from '../_coach/invite-email.ts'
import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import { createSfu, cutMedia, readSfuConfig } from '../_group-class/cloudflare.ts'
import { adminValue, LIVE_READY, liveMedia } from '../_group-class/sql.ts'
import {
  readNotificationId,
  sendGroupClassEmail,
  sendPendingNotifications,
  type ClaimedNotification,
} from '../_group-class/notify.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
}

const PROCESS_JOBS = `mutation ProcessGroupClassJobs { process_group_class_jobs { value } }`

const CLAIM = `
  mutation ClaimGroupClassNotifications($id: uuid) {
    claim_group_class_notifications(args: { p_id: $id }) { id user_id guest_id kind payload dedupe_key }
  }
`

const USER_EMAIL = `query GroupClassRecipient($id: uuid!) { user(id: $id) { email disabled } }`

const MARK_SENT = `
  mutation GroupClassNotificationSent($id: uuid!, $at: timestamptz!) {
    update_group_class_notifications_by_pk(pk_columns: { id: $id }, _set: { sent_at: $at }) { id }
  }
`

/** Au-delà, il reste assez de marge pour réagir avant l'arrêt des nouveaux lives (900 Go). */
const LIVE_ALERT_RATIO = 0.88

/** L'option « Live dans RCoach » suit la présence des identifiants vidéo. */
async function maintainLives() {
  const config = readSfuConfig()
  const usage = await adminValue(LIVE_READY, { ready: config !== null })
  if (Number(usage.month_gb) >= Number(usage.limit_gb) * LIVE_ALERT_RATIO) {
    console.error(`[group-class-notify] vidéo : ${usage.month_gb} Go sur ${usage.limit_gb} ce mois-ci`)
  }
  if (!config) return
  const { media } = await liveMedia('cut', {})
  await cutMedia(createSfu(config), media as Parameters<typeof cutMedia>[1], (message, error) =>
    console.error(`[group-class-notify] ${message}`, error),
  )
}

export default async function groupClassNotify(req: FunctionRequest, res: FunctionResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  if (!isValidWebhookSecret(req.headers['nhost-webhook-secret'], process.env.NHOST_WEBHOOK_SECRET)) {
    res.status(401).json({ error: 'Unauthorized.' })
    return
  }

  try {
    const id = readNotificationId(req.body)
    const jobs = id
      ? null
      : (await graphqlAdminRequest<{ process_group_class_jobs: { value: unknown } }>(PROCESS_JOBS))
          .process_group_class_jobs.value

    // Une panne vidéo ne doit pas retenir les emails.
    if (!id) await maintainLives().catch((error: unknown) => console.error('[group-class-notify] lives', error))

    const result = await sendPendingNotifications(
      {
        config: readInviteEmailConfig(),
        claim: async (messageId) =>
          (
            await graphqlAdminRequest<{ claim_group_class_notifications: ClaimedNotification[] }>(CLAIM, {
              id: messageId,
            })
          ).claim_group_class_notifications,
        emailOf: async (userId) => {
          const { user } = await graphqlAdminRequest<{
            user: { email: string | null; disabled: boolean } | null
          }>(USER_EMAIL, { id: userId })
          return user && !user.disabled ? user.email : null
        },
        send: sendGroupClassEmail,
        markSent: async (messageId) => {
          await graphqlAdminRequest(MARK_SENT, { id: messageId, at: new Date().toISOString() })
        },
        log: (message, error) => console.error(`[group-class-notify] ${message}`, error ?? ''),
      },
      id,
    )
    res.status(200).json({ ok: true, jobs, ...result })
  } catch (error) {
    console.error('[group-class-notify] failed', error)
    // 500 : Hasura rejoue une fois, puis la tâche planifiée reprend.
    res.status(500).json({ error: 'Traitement des cours impossible.' })
  }
}
