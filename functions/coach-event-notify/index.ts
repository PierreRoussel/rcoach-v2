/**
 * POST /coach-event-notify — event trigger Hasura sur coach_events (insert).
 * Audit P1-12 : email au coach quand un client accepte ou quitte.
 * Authentifié par l'en-tête nhost-webhook-secret ; idempotent (emailed_at).
 */
import {
  buildCoachEventEmail,
  isValidWebhookSecret,
  readCoachEventPayload,
  shouldEmailCoachEvent,
} from '../_coach/event-email.ts'
import { readInviteEmailConfig, sendInviteEmail } from '../_coach/invite-email.ts'
import { graphqlAdminRequest } from '../_exercise/hasura.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
}

const EVENT_CONTEXT = `
  query CoachEventContext($eventId: uuid!, $coachId: uuid!, $athleteId: uuid!) {
    coach_events_by_pk(id: $eventId) { id emailed_at }
    user(id: $coachId) { email }
    coach_notification_settings_by_pk(coach_id: $coachId) { email_enabled }
    athlete: profiles_by_pk(id: $athleteId) { display_name }
    coach_clients(
      where: { coach_id: { _eq: $coachId }, athlete_id: { _eq: $athleteId } }
      order_by: { created_at: desc }
      limit: 1
    ) { first_name last_name }
  }
`

const MARK_EMAILED = `
  mutation CoachEventEmailed($id: uuid!, $at: timestamptz!) {
    update_coach_events_by_pk(pk_columns: { id: $id }, _set: { emailed_at: $at }) { id }
  }
`

const NO_ATHLETE = '00000000-0000-0000-0000-000000000000'

export default async function coachEventNotify(req: FunctionRequest, res: FunctionResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  if (!isValidWebhookSecret(req.headers['nhost-webhook-secret'], process.env.NHOST_WEBHOOK_SECRET)) {
    res.status(401).json({ error: 'Unauthorized.' })
    return
  }

  const event = readCoachEventPayload(req.body)
  if (!event) {
    res.status(400).json({ error: 'Payload invalide.' })
    return
  }

  try {
    const context = await graphqlAdminRequest<{
      coach_events_by_pk: { id: string; emailed_at: string | null } | null
      user: { email: string | null } | null
      coach_notification_settings_by_pk: { email_enabled: boolean } | null
      athlete: { display_name: string | null } | null
      coach_clients: Array<{ first_name: string | null; last_name: string | null }>
    }>(EVENT_CONTEXT, {
      eventId: event.id,
      coachId: event.coach_id,
      athleteId: event.athlete_id ?? NO_ATHLETE,
    })
    if (!context.coach_events_by_pk) {
      res.status(200).json({ skipped: 'deleted' })
      return
    }
    const coachEmail = context.user?.email ?? null
    if (
      !shouldEmailCoachEvent({
        kind: event.kind,
        emailedAt: context.coach_events_by_pk.emailed_at,
        emailEnabled: context.coach_notification_settings_by_pk?.email_enabled,
        coachEmail,
      }) ||
      event.kind === 'workout_completed'
    ) {
      res.status(200).json({ skipped: 'not_emailed' })
      return
    }
    const config = readInviteEmailConfig()
    if (!config) {
      res.status(200).json({ skipped: 'email_not_configured' })
      return
    }
    const identity = context.coach_clients[0]
    const identityName = [identity?.first_name, identity?.last_name].filter(Boolean).join(' ')
    const message = buildCoachEventEmail({
      kind: event.kind,
      athleteName: identityName || context.athlete?.display_name || '',
      athleteId: event.athlete_id,
      appOrigin: config.appOrigin,
    })
    await sendInviteEmail(config, { to: coachEmail!, ...message })
    await graphqlAdminRequest(MARK_EMAILED, { id: event.id, at: new Date().toISOString() })
    res.status(200).json({ ok: true })
  } catch (error) {
    console.error('[coach-event-notify] failed', error)
    // 500 : Hasura rejoue (retry_conf), emailed_at évite les doublons.
    res.status(500).json({ error: 'Notification non envoyée.' })
  }
}
