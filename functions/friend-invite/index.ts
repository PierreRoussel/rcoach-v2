import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import { consumePersistentRateLimit, rateLimitKey } from '../_agent/rate-limit.ts'
import { readInviteEmailConfig, sendInviteEmail } from '../_coach/invite-email.ts'
import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import { applyFunctionCors, handleFunctionCorsPreflight } from '../_shared/cors.ts'
import { buildFriendInviteEmail } from '../_social/friend-invite-email.ts'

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

const DAY_MS = 24 * 60 * 60_000
const INVITES_PER_DAY = 20
/** Annuler puis réinviter la même adresse ne remet pas ce compteur à zéro. */
const INVITES_PER_RECIPIENT_PER_DAY = 3

const GET_FRIENDSHIP = `
  query FriendInviteRow($id: uuid!) {
    friendships_by_pk(id: $id) {
      requester_id
      addressee_id
      invited_email
      status
      requester { display_name }
    }
  }
`

const GET_USER_EMAIL = `
  query FriendInviteRecipient($id: uuid!) {
    user(id: $id) { email }
  }
`

type FriendshipRow = {
  requester_id: string
  addressee_id: string | null
  invited_email: string | null
  status: string
  requester: { display_name: string | null } | null
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Envoie l'email d'une demande d'ami en attente, à la demande de son auteur. */
export default async function friendInvite(req: FunctionRequest, res: FunctionResponse) {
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

  const friendshipId = readJsonBody<{ friendshipId?: unknown }>(req.body)?.friendshipId
  if (typeof friendshipId !== 'string' || !UUID.test(friendshipId)) {
    res.status(400).json({ error: 'Missing friendshipId.' })
    return
  }

  try {
    const { friendships_by_pk: row } = await graphqlAdminRequest<{
      friendships_by_pk: FriendshipRow | null
    }>(GET_FRIENDSHIP, { id: friendshipId })
    if (!row || row.requester_id !== userId) {
      res.status(404).json({ error: 'Invitation introuvable.' })
      return
    }
    if (row.status !== 'pending') {
      res.status(409).json({ error: "Cette invitation n'est plus en attente." })
      return
    }

    const config = readInviteEmailConfig()
    if (!config) {
      console.error('[friend-invite] RESEND_API_KEY / INVITE_EMAIL_FROM not configured')
      res.status(503).json({
        error: "L'envoi d'email n'est pas configuré sur le serveur.",
        code: 'email_not_configured',
      })
      return
    }

    const to = row.addressee_id
      ? (await graphqlAdminRequest<{ user: { email: string | null } | null }>(GET_USER_EMAIL, {
          id: row.addressee_id,
        })).user?.email
      : row.invited_email
    if (!to) {
      res.status(409).json({ error: "Cette invitation n'a pas d'adresse email." })
      return
    }

    const quotas = [
      {
        key: await rateLimitKey('friend-invite-to', `${userId}:${to.trim().toLowerCase()}`),
        limit: INVITES_PER_RECIPIENT_PER_DAY,
        error: 'Email déjà envoyé plusieurs fois à cette personne. Réessayez demain.',
      },
      {
        key: `friend-invite:${userId}`,
        limit: INVITES_PER_DAY,
        error: `Limite de ${INVITES_PER_DAY} emails d'invitation par jour atteinte. Réessayez demain.`,
      },
    ]
    for (const { key, limit, error } of quotas) {
      const quota = await consumePersistentRateLimit(key, { limit, windowMs: DAY_MS })
      if (!quota.ok) {
        res.status(429).json({ error })
        return
      }
    }

    await sendInviteEmail(config, {
      to,
      ...buildFriendInviteEmail({
        senderName: row.requester?.display_name,
        to,
        appOrigin: config.appOrigin,
        hasAccount: Boolean(row.addressee_id),
      }),
    })
  } catch (error) {
    console.error('[friend-invite] send failed', error)
    res.status(502).json({ error: "L'email d'invitation n'a pas pu être envoyé." })
    return
  }

  res.status(200).json({ ok: true })
}
