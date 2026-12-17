import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import {
  buildInviteEmail,
  inviteCooldownRemainingMs,
  readInviteEmailConfig,
  sendInviteEmail,
} from '../_coach/invite-email.ts'
import { consumePersistentRateLimit } from '../_agent/rate-limit.ts'
import { graphqlAdminRequest } from '../_exercise/hasura.ts'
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

const COACH_INVITES_PER_DAY = 30

const GET_INVITATION = `
  query CoachInviteRow($id: uuid!) {
    coach_clients_by_pk(id: $id) {
      id
      coach_id
      invited_email
      status
      last_invited_at
      coach { display_name }
    }
  }
`

const MARK_INVITED = `
  mutation CoachInviteSent($id: uuid!, $at: timestamptz!) {
    update_coach_clients_by_pk(
      pk_columns: { id: $id }
      _set: { last_invited_at: $at }
      _inc: { invite_count: 1 }
    ) { id last_invited_at invite_count }
  }
`

type InvitationRow = {
  id: string
  coach_id: string
  invited_email: string | null
  status: string
  last_invited_at: string | null
  coach: { display_name: string | null } | null
}

export default async function coachInvite(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return
  applyFunctionCors(req, res)

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const accessToken = readBearerToken(req.headers)
  const userId = accessToken ? await readUserIdFromAccessToken(accessToken) : null
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized.' })
    return
  }

  const body = readJsonBody<{ clientId?: string }>(req.body)
  if (!body?.clientId) {
    res.status(400).json({ error: 'Missing clientId.' })
    return
  }

  const data = await graphqlAdminRequest<{ coach_clients_by_pk: InvitationRow | null }>(
    GET_INVITATION,
    { id: body.clientId },
  )
  const row = data.coach_clients_by_pk
  if (!row || row.coach_id !== userId) {
    res.status(404).json({ error: 'Invitation introuvable.' })
    return
  }
  if (row.status !== 'pending' || !row.invited_email) {
    res.status(409).json({ error: "Cette invitation n'est plus en attente." })
    return
  }

  const waitMs = inviteCooldownRemainingMs(row.last_invited_at)
  if (waitMs > 0) {
    res.status(429).json({
      error: `Invitation déjà envoyée, réessayez dans ${Math.ceil(waitMs / 1000)} s.`,
    })
    return
  }

  const config = readInviteEmailConfig()
  if (!config) {
    console.error('[coach-invite] RESEND_API_KEY / INVITE_EMAIL_FROM not configured')
    res.status(503).json({
      error: "L'envoi d'email n'est pas configuré sur le serveur.",
      code: 'email_not_configured',
    })
    return
  }

  // Audit sécurité M5 : plafond d'emails d'invitation par compte, en plus du délai par ligne.
  const quota = await consumePersistentRateLimit(`coach-invite:${userId}`, {
    limit: COACH_INVITES_PER_DAY,
    windowMs: 24 * 60 * 60_000,
  })
  if (!quota.ok) {
    res.status(429).json({
      error: `Limite de ${COACH_INVITES_PER_DAY} invitations par jour atteinte. Réessayez demain.`,
    })
    return
  }

  try {
    const message = buildInviteEmail({
      coachName: row.coach?.display_name ?? '',
      to: row.invited_email,
      appOrigin: config.appOrigin,
    })
    await sendInviteEmail(config, { to: row.invited_email, ...message })
  } catch (error) {
    console.error('[coach-invite] send failed', error)
    res.status(502).json({ error: "L'email d'invitation n'a pas pu être envoyé." })
    return
  }

  const sentAt = new Date().toISOString()
  await graphqlAdminRequest(MARK_INVITED, { id: row.id, at: sentAt })
  res.status(200).json({ ok: true, sentAt })
}
