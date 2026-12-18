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

/**
 * Archivés masqués par défaut, sauf ceux que `keep` retient (ex. notification non lue
 * « A quitté le suivi » : le coach doit pouvoir la voir et la marquer comme lue).
 */
export function filterClientsByArchive<T extends Pick<CoachClient, 'status'>>(
  clients: readonly T[],
  showArchived: boolean,
  keep?: (client: T) => boolean,
): T[] {
  return showArchived
    ? [...clients]
    : clients.filter((c) => c.status !== 'archived' || Boolean(keep?.(c)))
}

/**
 * Fiche client fermée au coach : profil masqué par Hasura, ou relation archivée / absente
 * (l'athlète a quitté le suivi, ou le coach l'a archivé). Jamais pour son propre profil.
 */
export function isClientRecordClosed(input: {
  isSelf: boolean
  hasProfile: boolean
  /** Statut de la relation trouvée ; `undefined` tant que la liste n'est pas chargée. */
  relationStatus: CoachClient['status'] | null | undefined
}): boolean {
  if (input.isSelf) return false
  if (!input.hasProfile) return true
  if (input.relationStatus === undefined) return false
  return input.relationStatus !== 'active' && input.relationStatus !== 'pending'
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

/** À partir de ce nombre de relations, la liste clients propose une recherche. */
export const CLIENT_SEARCH_MIN_COUNT = 6

function normalizeClientSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

/** Recherche insensible à la casse et aux accents sur le nom et l'email du client. */
export function filterClientsByQuery<
  T extends Pick<CoachClient, 'invited_email'> & { athlete?: { display_name?: string | null } | null },
>(clients: readonly T[], query: string): T[] {
  const needle = normalizeClientSearch(query)
  if (!needle) return [...clients]
  return clients.filter((client) =>
    normalizeClientSearch(
      `${client.athlete?.display_name ?? ''} ${client.invited_email ?? ''}`,
    ).includes(needle),
  )
}
