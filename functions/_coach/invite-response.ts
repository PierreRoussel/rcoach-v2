export type InviteAction =
  | 'list'
  | 'coaches'
  | 'accept'
  | 'decline'
  | 'leave'
  | 'claim'
  | 'confirm-claim'
  | 'reject-claim'
  | 'sharing'
  | 'request-sharing'
  | 'dismiss-sharing-request'

/** Opt-in athlète (adr-coach-data-sharing-opt-in) : colonnes coach_clients modifiées. */
export type SharingPatch = {
  share_body_metrics?: boolean
  share_nutrition?: boolean
}

const CLIENT_ACTIONS = new Set([
  'accept',
  'decline',
  'leave',
  'confirm-claim',
  'reject-claim',
  'request-sharing',
  'dismiss-sharing-request',
])

export function parseInviteAction(
  body: unknown,
): { action: InviteAction; clientId?: string; code?: string; sharing?: SharingPatch } | null {
  if (!body || typeof body !== 'object') return null
  const { action, clientId, code, sharing } = body as {
    action?: unknown
    clientId?: unknown
    code?: unknown
    sharing?: unknown
  }
  if (action === 'list' || action === 'coaches') return { action }
  if (action === 'sharing') {
    const patch = parseSharingPatch(sharing)
    return patch && typeof clientId === 'string' && clientId ? { action, clientId, sharing: patch } : null
  }
  if (action === 'claim') {
    const normalized = normalizeInviteCode(code)
    return normalized ? { action, code: normalized } : null
  }
  if (typeof action === 'string' && CLIENT_ACTIONS.has(action) && typeof clientId === 'string' && clientId) {
    return { action: action as InviteAction, clientId }
  }
  return null
}

/**
 * Partage choisi par l'athlète : `{ bodyMetrics?: boolean, nutrition?: boolean }`,
 * au moins un booléen. Toute autre clé est ignorée (jamais d'écriture libre).
 */
export function parseSharingPatch(value: unknown): SharingPatch | null {
  if (!value || typeof value !== 'object') return null
  const { bodyMetrics, nutrition } = value as { bodyMetrics?: unknown; nutrition?: unknown }
  const patch: SharingPatch = {}
  if (typeof bodyMetrics === 'boolean') patch.share_body_metrics = bodyMetrics
  if (typeof nutrition === 'boolean') patch.share_nutrition = nutrition
  return Object.keys(patch).length ? patch : null
}

/** P2-02 — code d'invitation : 10 caractères hexadécimaux, saisie tolérante (espaces, tirets, casse). */
export function normalizeInviteCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const code = value.replace(/[\s-]/g, '').toUpperCase()
  return /^[0-9A-F]{10}$/.test(code) ? code : null
}

export type ClaimableInvite = {
  coach_id: string
  status: string
  claimed_by: string | null
}

/**
 * P2-02 — l'athlète peut-il réclamer cette invitation ? La réclamation ne crée
 * pas la relation : le coach doit la confirmer en voyant l'adresse du compte.
 */
export function claimDecision(
  row: ClaimableInvite | null,
  user: { id: string; emailVerified: boolean },
): { ok: true } | { ok: false; status: number; error: string } {
  if (!user.emailVerified) {
    return { ok: false, status: 403, error: 'Vérifiez votre adresse email avant de rejoindre un coach.' }
  }
  if (!row || row.status !== 'pending') {
    return { ok: false, status: 404, error: 'Code invalide ou invitation déjà traitée.' }
  }
  if (row.coach_id === user.id) {
    return { ok: false, status: 409, error: 'Vous ne pouvez pas être votre propre client.' }
  }
  if (row.claimed_by && row.claimed_by !== user.id) {
    return { ok: false, status: 409, error: 'Ce code a déjà été utilisé. Demandez un nouveau code à votre coach.' }
  }
  return { ok: true }
}

/** Invitations are matched on the verified account email, case-insensitively. */
export function invitationMatchesUser(
  invitedEmail: string | null,
  user: { email: string | null; emailVerified: boolean },
): boolean {
  if (!invitedEmail || !user.email || !user.emailVerified) return false
  return invitedEmail.trim().toLowerCase() === user.email.trim().toLowerCase()
}

/** Fiche d'identité tenue par le coach sur l'athlète (droit d'accès RGPD). */
export type CoachHeldIdentity = {
  firstName: string | null
  lastName: string | null
  birthDate: string | null
  phone: string | null
  contactEmail: string | null
}

export type MyCoachRow = {
  id: string
  created_at: string
  first_name?: string | null
  last_name?: string | null
  birth_date?: string | null
  phone?: string | null
  contact_email?: string | null
  share_body_metrics?: boolean | null
  share_nutrition?: boolean | null
  sharing_requested_at?: string | null
  coach: {
    id: string
    display_name: string | null
    avatar_url: string | null
    /** Profil pro (onboarding coach) : seuls ces deux champs sortent vers l'athlète. */
    coach_profile?: { display_name_pro: string | null; business_name: string | null } | null
  } | null
}

/**
 * Ligne `coach_clients` → réponse athlète (action `coaches`). Le select GraphQL
 * de `coach_clients` est réservé au coach (P1-15) : l'athlète lit ici, et
 * seulement ici, les données d'identité que son coach détient sur lui.
 * Jamais invited_email / invite_count / last_invited_at.
 */
export function mapMyCoachRow(row: MyCoachRow) {
  const identity: CoachHeldIdentity = {
    firstName: row.first_name ?? null,
    lastName: row.last_name ?? null,
    birthDate: row.birth_date ?? null,
    phone: row.phone ?? null,
    contactEmail: row.contact_email ?? null,
  }
  return {
    id: row.id,
    coachName:
      row.coach?.coach_profile?.display_name_pro?.trim() || row.coach?.display_name || 'Coach',
    businessName: row.coach?.coach_profile?.business_name?.trim() || null,
    avatarUrl: row.coach?.avatar_url ?? null,
    since: row.created_at,
    identity,
    sharing: {
      bodyMetrics: row.share_body_metrics === true,
      nutrition: row.share_nutrition === true,
    },
    /** Demande de partage du coach en attente de réponse (null sinon). */
    sharingRequestedAt: row.sharing_requested_at ?? null,
  }
}
