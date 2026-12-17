import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import { consumePersistentRateLimit } from '../_agent/rate-limit.ts'
import {
  claimDecision,
  invitationMatchesUser,
  mapMyCoachRow,
  parseInviteAction,
  type MyCoachRow,
} from '../_coach/invite-response.ts'
import { buildSharingRequestEmail, sharingRequestDecision } from '../_coach/sharing-request.ts'
import { readInviteEmailConfig, sendInviteEmail } from '../_coach/invite-email.ts'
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

const GET_USER = `
  query InviteUser($id: uuid!) {
    user(id: $id) { id email emailVerified }
  }
`

const LIST_PENDING = `
  query PendingCoachInvites($email: String!) {
    coach_clients(
      where: { status: { _eq: "pending" }, invited_email: { _eq: $email } }
      order_by: { created_at: desc }
    ) {
      id
      coach_id
      invited_email
      created_at
      coach { id display_name }
    }
  }
`

const GET_ONE = `
  query CoachInviteForAthlete($id: uuid!) {
    coach_clients_by_pk(id: $id) { id coach_id invited_email status }
  }
`

const EXISTING_LINK = `
  query ExistingCoachLink($coachId: uuid!, $athleteId: uuid!) {
    coach_clients(where: { coach_id: { _eq: $coachId }, athlete_id: { _eq: $athleteId } }) {
      id
    }
  }
`

const MY_COACHES = `
  query MyCoaches($athleteId: uuid!) {
    coach_clients(
      where: { athlete_id: { _eq: $athleteId }, status: { _eq: "active" } }
      order_by: { created_at: asc }
    ) {
      id
      created_at
      first_name
      last_name
      birth_date
      phone
      contact_email
      share_body_metrics
      share_nutrition
      sharing_requested_at
      coach { id display_name avatar_url coach_profile { display_name_pro business_name } }
    }
  }
`

const GET_LINK = `
  query CoachLinkForAthlete($id: uuid!) {
    coach_clients_by_pk(id: $id) { id athlete_id status }
  }
`

const GET_BY_CODE = `
  query CoachInviteByCode($code: String!) {
    coach_clients(where: { invite_code: { _eq: $code } }, limit: 1) {
      id
      coach_id
      status
      claimed_by
      coach { display_name }
    }
  }
`

const GET_CLAIM = `
  query CoachInviteClaim($id: uuid!) {
    coach_clients_by_pk(id: $id) { id coach_id status claimed_by }
  }
`

const SET_CLAIM = `
  mutation SetCoachInviteClaim($id: uuid!, $set: coach_clients_set_input!) {
    update_coach_clients_by_pk(pk_columns: { id: $id }, _set: $set) { id }
  }
`

const SET_STATUS = `
  mutation RespondCoachInvite($id: uuid!, $set: coach_clients_set_input!) {
    update_coach_clients_by_pk(pk_columns: { id: $id }, _set: $set) { id status }
  }
`

type SharingRequestRow = {
  id: string
  coach_id: string
  athlete_id: string | null
  status: string
  share_body_metrics: boolean | null
  share_nutrition: boolean | null
  sharing_requested_at: string | null
}

type PendingInvite = {
  id: string
  coach_id: string
  invited_email: string | null
  created_at: string
  coach: { id: string; display_name: string | null } | null
}

/** Relie l'athlète au coach (réactive une ancienne relation plutôt que dupliquer). */
async function activateLink(rowId: string, coachId: string, athleteId: string) {
  const existing = await graphqlAdminRequest<{ coach_clients: Array<{ id: string }> }>(
    EXISTING_LINK,
    { coachId, athleteId },
  )
  const other = existing.coach_clients.find((link) => link.id !== rowId)
  if (other) {
    // Already linked to this coach through another row: reactivate it, retire this invite.
    await graphqlAdminRequest(SET_STATUS, { id: rowId, set: { status: 'archived' } })
    await graphqlAdminRequest(SET_STATUS, { id: other.id, set: { status: 'active' } })
  } else {
    await graphqlAdminRequest(SET_STATUS, {
      id: rowId,
      set: { status: 'active', athlete_id: athleteId },
    })
  }
}

const SET_SHARING = `
  mutation SetCoachDataSharing($id: uuid!, $set: coach_clients_set_input!) {
    update_coach_clients_by_pk(pk_columns: { id: $id }, _set: $set) {
      id
      share_body_metrics
      share_nutrition
    }
  }
`

const GET_SHARING_REQUEST = `
  query CoachSharingRequest($id: uuid!) {
    coach_clients_by_pk(id: $id) {
      id
      coach_id
      athlete_id
      status
      share_body_metrics
      share_nutrition
      sharing_requested_at
      coach { display_name coach_profile { display_name_pro } }
    }
  }
`

const SET_SHARING_REQUEST = `
  mutation SetCoachSharingRequest($id: uuid!, $at: timestamptz) {
    update_coach_clients_by_pk(pk_columns: { id: $id }, _set: { sharing_requested_at: $at }) { id }
  }
`

const CLEAR_CLAIM = { claimed_by: null, claimed_email: null, claimed_at: null }

export default async function coachInviteRespond(req: FunctionRequest, res: FunctionResponse) {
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

  const input = parseInviteAction(readJsonBody(req.body))
  if (!input) {
    res.status(400).json({ error: 'Requête invalide.' })
    return
  }

  try {
    if (input.action === 'coaches') {
      const data = await graphqlAdminRequest<{ coach_clients: MyCoachRow[] }>(MY_COACHES, {
        athleteId: userId,
      })
      res.status(200).json({ coaches: data.coach_clients.map(mapMyCoachRow) })
      return
    }

    if (input.action === 'leave') {
      const { coach_clients_by_pk: link } = await graphqlAdminRequest<{
        coach_clients_by_pk: { id: string; athlete_id: string | null; status: string } | null
      }>(GET_LINK, { id: input.clientId })
      if (!link || link.athlete_id !== userId || link.status !== 'active') {
        res.status(404).json({ error: 'Relation introuvable.' })
        return
      }
      await graphqlAdminRequest(SET_STATUS, { id: link.id, set: { status: 'archived' } })
      res.status(200).json({ ok: true, status: 'archived' })
      return
    }

    // Opt-in athlète : seul l'athlète d'une relation active choisit ce que son coach voit.
    if (input.action === 'sharing') {
      const { coach_clients_by_pk: link } = await graphqlAdminRequest<{
        coach_clients_by_pk: { id: string; athlete_id: string | null; status: string } | null
      }>(GET_LINK, { id: input.clientId })
      if (!link || link.athlete_id !== userId || link.status !== 'active' || !input.sharing) {
        res.status(404).json({ error: 'Relation introuvable.' })
        return
      }
      const data = await graphqlAdminRequest<{
        update_coach_clients_by_pk: { share_body_metrics: boolean; share_nutrition: boolean } | null
      }>(SET_SHARING, { id: link.id, set: { ...input.sharing, sharing_requested_at: null } })
      const updated = data.update_coach_clients_by_pk
      res.status(200).json({
        ok: true,
        sharing: {
          bodyMetrics: updated?.share_body_metrics === true,
          nutrition: updated?.share_nutrition === true,
        },
      })
      return
    }

    // L'athlète répond « plus tard » à une demande de partage : rien n'est partagé.
    if (input.action === 'dismiss-sharing-request') {
      const { coach_clients_by_pk: link } = await graphqlAdminRequest<{
        coach_clients_by_pk: { id: string; athlete_id: string | null; status: string } | null
      }>(GET_LINK, { id: input.clientId })
      if (!link || link.athlete_id !== userId) {
        res.status(404).json({ error: 'Relation introuvable.' })
        return
      }
      await graphqlAdminRequest(SET_SHARING_REQUEST, { id: link.id, at: null })
      res.status(200).json({ ok: true })
      return
    }

    // Le coach demande le partage des données de santé (une fois par semaine au plus).
    if (input.action === 'request-sharing') {
      const { coach_clients_by_pk: link } = await graphqlAdminRequest<{
        coach_clients_by_pk:
          | (SharingRequestRow & {
              coach: {
                display_name: string | null
                coach_profile: { display_name_pro: string | null } | null
              } | null
            })
          | null
      }>(GET_SHARING_REQUEST, { id: input.clientId })
      const decision = sharingRequestDecision(link, userId)
      if (!decision.ok) {
        res.status(decision.status).json({ error: decision.error })
        return
      }
      const requestedAt = new Date().toISOString()
      await graphqlAdminRequest(SET_SHARING_REQUEST, { id: link!.id, at: requestedAt })

      // Email best effort : la demande reste visible dans l'app même si l'envoi échoue.
      let emailed = false
      const config = readInviteEmailConfig()
      if (config) {
        try {
          const { user: athlete } = await graphqlAdminRequest<{
            user: { email: string | null; emailVerified: boolean } | null
          }>(GET_USER, { id: link!.athlete_id })
          if (athlete?.email) {
            const coachName =
              link!.coach?.coach_profile?.display_name_pro?.trim() || link!.coach?.display_name || ''
            await sendInviteEmail(config, {
              to: athlete.email,
              ...buildSharingRequestEmail({ coachName, appOrigin: config.appOrigin }),
            })
            emailed = true
          }
        } catch (error) {
          console.error('[coach-invite-respond] sharing request email failed', error)
        }
      }
      res.status(200).json({ ok: true, requestedAt, emailed })
      return
    }

    // P2-02 : le coach confirme (ou refuse) une réclamation par code.
    if (input.action === 'confirm-claim' || input.action === 'reject-claim') {
      const { coach_clients_by_pk: claim } = await graphqlAdminRequest<{
        coach_clients_by_pk: { id: string; coach_id: string; status: string; claimed_by: string | null } | null
      }>(GET_CLAIM, { id: input.clientId })
      if (!claim || claim.coach_id !== userId || claim.status !== 'pending' || !claim.claimed_by) {
        res.status(404).json({ error: 'Demande introuvable ou déjà traitée.' })
        return
      }
      if (input.action === 'reject-claim') {
        await graphqlAdminRequest(SET_CLAIM, { id: claim.id, set: CLEAR_CLAIM })
        res.status(200).json({ ok: true, status: 'pending' })
        return
      }
      await activateLink(claim.id, claim.coach_id, claim.claimed_by)
      res.status(200).json({ ok: true, status: 'active' })
      return
    }

    const { user } = await graphqlAdminRequest<{
      user: { id: string; email: string | null; emailVerified: boolean } | null
    }>(GET_USER, { id: userId })
    if (!user?.email) {
      if (input.action === 'claim') {
        res.status(403).json({ error: 'Ajoutez et vérifiez une adresse email avant de rejoindre un coach.' })
        return
      }
      res.status(200).json({ invitations: [] })
      return
    }
    const email = user.email.trim().toLowerCase()

    if (input.action === 'claim') {
      // Anti force brute : 10 essais par heure et par compte, partagé entre instances.
      const rate = await consumePersistentRateLimit(`coach-invite-claim:${userId}`, {
        limit: 10,
        windowMs: 60 * 60_000,
      })
      if (!rate.ok) {
        res.status(429).json({ error: 'Trop de tentatives, réessayez plus tard.' })
        return
      }
      const { coach_clients: matches } = await graphqlAdminRequest<{
        coach_clients: Array<{
          id: string
          coach_id: string
          status: string
          claimed_by: string | null
          coach: { display_name: string | null } | null
        }>
      }>(GET_BY_CODE, { code: input.code })
      const invite = matches[0] ?? null
      const decision = claimDecision(invite, { id: userId, emailVerified: user.emailVerified })
      if (!decision.ok || !invite) {
        const failure = decision.ok ? { status: 404, error: 'Code invalide.' } : decision
        res.status(failure.status).json({ error: failure.error })
        return
      }
      await graphqlAdminRequest(SET_CLAIM, {
        id: invite.id,
        set: { claimed_by: userId, claimed_email: email, claimed_at: new Date().toISOString() },
      })
      res.status(200).json({ ok: true, status: 'claimed', coachName: invite.coach?.display_name ?? 'Votre coach' })
      return
    }

    if (input.action === 'list') {
      if (!user.emailVerified) {
        res.status(200).json({ invitations: [], emailVerified: false })
        return
      }
      const data = await graphqlAdminRequest<{ coach_clients: PendingInvite[] }>(LIST_PENDING, {
        email,
      })
      res.status(200).json({
        invitations: data.coach_clients
          .filter((row) => row.coach_id !== userId)
          .map((row) => ({
            id: row.id,
            coachName: row.coach?.display_name ?? 'Un coach',
            createdAt: row.created_at,
          })),
        emailVerified: true,
      })
      return
    }

    const { coach_clients_by_pk: row } = await graphqlAdminRequest<{
      coach_clients_by_pk: {
        id: string
        coach_id: string
        invited_email: string | null
        status: string
      } | null
    }>(GET_ONE, { id: input.clientId })

    if (!row || row.status !== 'pending' || !invitationMatchesUser(row.invited_email, user)) {
      res.status(404).json({ error: 'Invitation introuvable ou déjà traitée.' })
      return
    }
    if (row.coach_id === userId) {
      res.status(409).json({ error: 'Vous ne pouvez pas être votre propre client.' })
      return
    }

    if (input.action === 'decline') {
      await graphqlAdminRequest(SET_STATUS, { id: row.id, set: { status: 'archived' } })
      res.status(200).json({ ok: true, status: 'archived' })
      return
    }

    await activateLink(row.id, row.coach_id, userId)
    res.status(200).json({ ok: true, status: 'active' })
  } catch (error) {
    console.error('[coach-invite-respond] failed', error)
    res.status(500).json({ error: "Impossible de traiter l'invitation." })
  }
}
