/**
 * P1-12 — email au coach pour les événements importants de ses clients.
 * Pur (testable) : décision d'envoi, lecture du payload Hasura, contenu.
 */
import { timingSafeEqual } from 'node:crypto'

export type CoachEventKind = 'accepted' | 'relation_ended' | 'workout_completed'

export type CoachEventRow = {
  id: string
  coach_id: string
  athlete_id: string | null
  kind: CoachEventKind
}

/** Séances faites : badge in-app seulement (un email par séance serait du bruit). */
export const EMAILED_COACH_EVENT_KINDS: ReadonlySet<CoachEventKind> = new Set(['accepted', 'relation_ended'])

export function shouldEmailCoachEvent(input: {
  kind: CoachEventKind
  emailedAt: string | null
  emailEnabled: boolean | null | undefined
  coachEmail: string | null | undefined
}): boolean {
  return (
    EMAILED_COACH_EVENT_KINDS.has(input.kind) &&
    !input.emailedAt &&
    input.emailEnabled !== false &&
    Boolean(input.coachEmail)
  )
}

/** Payload d'event trigger Hasura (`event.data.new`) → ligne coach_events. */
export function readCoachEventPayload(body: unknown): CoachEventRow | null {
  const row = (body as { event?: { data?: { new?: unknown } } } | null)?.event?.data?.new as
    | Partial<CoachEventRow>
    | undefined
  if (!row || typeof row.id !== 'string' || typeof row.coach_id !== 'string') return null
  if (row.kind !== 'accepted' && row.kind !== 'relation_ended' && row.kind !== 'workout_completed') return null
  return { id: row.id, coach_id: row.coach_id, athlete_id: row.athlete_id ?? null, kind: row.kind }
}

/** Vérifie l'en-tête `nhost-webhook-secret` (comparaison à temps constant). */
export function isValidWebhookSecret(received: unknown, expected: string | undefined): boolean {
  if (!expected || typeof received !== 'string') return false
  const a = Buffer.from(received)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildCoachEventEmail(input: {
  kind: 'accepted' | 'relation_ended'
  athleteName: string
  athleteId: string | null
  appOrigin: string
}): { subject: string; html: string; text: string } {
  const name = input.athleteName.trim() || 'Un client'
  const url =
    input.kind === 'accepted' && input.athleteId
      ? `${input.appOrigin}/coach/clients/${encodeURIComponent(input.athleteId)}`
      : `${input.appOrigin}/coach/clients`
  const subject =
    input.kind === 'accepted' ? `${name} a accepté votre invitation` : `${name} a mis fin au suivi`
  const sentence =
    input.kind === 'accepted'
      ? `${name} a accepté votre invitation : vous pouvez lui assigner un programme.`
      : `${name} a mis fin au suivi. Ses programmes en cours sont clôturés.`
  const text = [
    'Bonjour,',
    '',
    sentence,
    '',
    `Ouvrir RCoach : ${url}`,
    '',
    'Vous pouvez désactiver ces emails dans Profil → Configuration du compte → Espace coach.',
  ].join('\n')
  const html = `<!doctype html><html lang="fr"><body style="font-family:Arial,sans-serif;color:#111;">
<p>Bonjour,</p>
<p>${escapeHtml(sentence)}</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#111;color:#fff;text-decoration:none;font-weight:bold;">Ouvrir RCoach</a></p>
<p style="font-size:12px;color:#666;">Vous pouvez désactiver ces emails dans Profil → Configuration du compte → Espace coach.</p>
</body></html>`
  return { subject, html, text }
}
