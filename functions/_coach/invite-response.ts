export type InviteAction = 'list' | 'coaches' | 'accept' | 'decline' | 'leave'

export function parseInviteAction(body: unknown): { action: InviteAction; clientId?: string } | null {
  if (!body || typeof body !== 'object') return null
  const { action, clientId } = body as { action?: unknown; clientId?: unknown }
  if (action === 'list' || action === 'coaches') return { action }
  if ((action === 'accept' || action === 'decline' || action === 'leave') && typeof clientId === 'string' && clientId) {
    return { action, clientId }
  }
  return null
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
  coach: { id: string; display_name: string | null; avatar_url: string | null } | null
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
    coachName: row.coach?.display_name ?? 'Coach',
    avatarUrl: row.coach?.avatar_url ?? null,
    since: row.created_at,
    identity,
  }
}
