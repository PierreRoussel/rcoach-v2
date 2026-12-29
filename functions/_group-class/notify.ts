/** Vide la file d'emails des cours. Dépendances injectées : testable sans réseau. */
import type { InviteEmailConfig } from '../_coach/invite-email.ts'
import { buildGroupClassEmail, type NotificationItem, type NotificationKind } from './email.ts'

export type ClaimedNotification = {
  id: string
  user_id: string | null
  guest_id?: string | null
  kind: NotificationKind
  payload: { items: NotificationItem[]; guest?: { email: string; token: string } | null }
  dedupe_key: string
}

export type NotifyDeps = {
  config: InviteEmailConfig | null
  /** Réserve atomiquement un message précis, ou jusqu'à 50 en retard. */
  claim: (id: string | null) => Promise<ClaimedNotification[]>
  emailOf: (userId: string) => Promise<string | null>
  send: (
    config: InviteEmailConfig,
    message: { to: string; subject: string; html: string; text: string; ics: string | null; dedupeKey: string },
  ) => Promise<void>
  markSent: (id: string) => Promise<void>
  log: (message: string, error?: unknown) => void
}

/** Resend accepte 2 requêtes par seconde par défaut : envois un par un, avec un plafond par passage. */
const MAX_BATCHES = 4

export async function sendPendingNotifications(deps: NotifyDeps, id: string | null) {
  const { config } = deps
  // Sans configuration, ne pas consommer les essais : tout partira quand l'email sera réglé.
  if (!config) return { sent: 0, failed: 0, skipped: 'email_not_configured' as const }
  let sent = 0
  let failed = 0

  for (let batch = 0; batch < (id ? 1 : MAX_BATCHES); batch += 1) {
    const claimed = await deps.claim(id)
    for (const row of claimed) {
      try {
        const guest = row.payload.guest ?? null
        const to = row.user_id ? await deps.emailOf(row.user_id) : (guest?.email ?? null)
        if (to) {
          const email = buildGroupClassEmail(row.kind, row.payload.items, config.appOrigin, new Date(), row.user_id ? null : guest)
          await deps.send(config, { to, ...email, dedupeKey: row.dedupe_key })
          sent += 1
        }
        await deps.markSent(row.id)
      } catch (error) {
        failed += 1
        // Le verrou de 5 minutes expire, la tâche planifiée reprend (5 essais au plus).
        deps.log(`envoi ${row.id} en échec`, error)
      }
    }
    if (claimed.length < 50) break
  }
  return { sent, failed }
}

export async function sendGroupClassEmail(
  config: InviteEmailConfig,
  message: { to: string; subject: string; html: string; text: string; ics: string | null; dedupeKey: string },
  fetchImpl: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<void> {
  const request = () =>
    fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': message.dedupeKey,
      },
      body: JSON.stringify({
        from: config.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.ics
          ? { attachments: [{ filename: 'cours.ics', content: Buffer.from(message.ics, 'utf8').toString('base64') }] }
          : {}),
      }),
    })

  let response = await request()
  for (let attempt = 1; response.status === 429 && attempt <= 3; attempt += 1) {
    await wait(attempt * 1000)
    response = await request()
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Email provider error ${response.status}: ${detail.slice(0, 300)}`)
  }
}

/** Payload d'event trigger → id du message ; null pour la tâche planifiée. */
export function readNotificationId(body: unknown): string | null {
  const id = (body as { event?: { data?: { new?: { id?: unknown } } } } | null)?.event?.data?.new?.id
  return typeof id === 'string' ? id : null
}
