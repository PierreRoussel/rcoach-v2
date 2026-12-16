import type { CoachClient } from '@/lib/graphql/operations'

export function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase()
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidInviteEmail(email: string): boolean {
  return EMAIL_PATTERN.test(normalizeInviteEmail(email))
}

type InvitationLike = Pick<CoachClient, 'invited_email' | 'status'>

/** Live (non-archived) relation already using this email, if any. */
export function findLiveClientByEmail<T extends InvitationLike>(
  clients: readonly T[],
  email: string,
): T | null {
  const target = normalizeInviteEmail(email)
  if (!target) return null
  return (
    clients.find(
      (client) =>
        client.status !== 'archived' &&
        client.invited_email != null &&
        normalizeInviteEmail(client.invited_email) === target,
    ) ?? null
  )
}

export function filterClientsByArchive<T extends Pick<CoachClient, 'status'>>(
  clients: readonly T[],
  showArchived: boolean,
): T[] {
  return showArchived ? [...clients] : clients.filter((c) => c.status !== 'archived')
}

export function countArchivedClients(clients: readonly Pick<CoachClient, 'status'>[]): number {
  return clients.filter((c) => c.status === 'archived').length
}

/** Postgres unique violation on the live (coach, email) index, as surfaced by Hasura. */
export function isDuplicateInviteError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return /coach_clients_coach_email_live_uidx|uniqueness violation|unique constraint/i.test(message)
}

export const COACH_CLIENT_STATUS_LABELS: Record<CoachClient['status'], string> = {
  pending: 'En attente',
  active: 'Actif',
  archived: 'Archivé',
}

/**
 * P1-14 — « Restaurer » repasse l'invitation en attente puis renvoie l'email
 * (cooldown respecté côté serveur). Message affiché selon le résultat d'envoi.
 */
export function restoreInviteMessage(
  email: string | null | undefined,
  result: { sent: true } | { sent: false; error: string },
): { variant: 'success' | 'error'; text: string } {
  const target = email ?? 'ce client'
  if (result.sent) {
    return { variant: 'success', text: `Invitation restaurée et renvoyée à ${target}.` }
  }
  return {
    variant: 'error',
    text: `Invitation restaurée, mais l'email n'est pas parti (${result.error}). Cliquez sur « Renvoyer » plus tard.`,
  }
}

/** P2-02 — affichage lisible du code (ABCDE-12345). */
export function formatInviteCode(code: string | null | undefined): string | null {
  if (!code) return null
  const clean = code.replace(/[\s-]/g, '').toUpperCase()
  return clean.length === 10 ? `${clean.slice(0, 5)}-${clean.slice(5)}` : clean
}

/** P2-02 — saisie côté athlète : null tant que le code n'a pas le bon format. */
export function parseInviteCodeInput(value: string): string | null {
  const code = value.replace(/[\s-]/g, '').toUpperCase()
  return /^[0-9A-F]{10}$/.test(code) ? code : null
}
