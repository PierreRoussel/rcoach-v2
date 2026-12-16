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
