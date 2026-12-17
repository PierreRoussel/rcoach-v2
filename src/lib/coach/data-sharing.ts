import type { CoachClient } from '@/lib/graphql/operations'

/**
 * Opt-in athlète (adr-coach-data-sharing-opt-in) : ce que le coach peut lire.
 * Les permissions Hasura font foi ; ces helpers ne servent qu'à l'affichage.
 */
export type CoachDataAccess = {
  bodyMetrics: boolean
  nutrition: boolean
}

type SharingSource = Pick<CoachClient, 'status' | 'share_body_metrics' | 'share_nutrition'>

/** Profil sportif du coach lui-même : tout est visible. Sinon, relation active + opt-in. */
export function resolveCoachDataAccess(relation: SharingSource | null, isSelf: boolean): CoachDataAccess {
  if (isSelf) {
    return { bodyMetrics: true, nutrition: true }
  }
  const active = relation?.status === 'active'
  return {
    bodyMetrics: active && relation?.share_body_metrics === true,
    nutrition: active && relation?.share_nutrition === true,
  }
}

/** Libellé court pour la liste des clients ; null hors relation active. */
export function coachDataSharingLabel(relation: SharingSource): string | null {
  if (relation.status !== 'active') {
    return null
  }
  const { bodyMetrics, nutrition } = resolveCoachDataAccess(relation, false)
  if (bodyMetrics && nutrition) return 'Corps + nutrition partagés'
  if (bodyMetrics) return 'Corps partagé'
  if (nutrition) return 'Nutrition partagée'
  return 'Santé non partagée'
}

export const NOT_SHARED_HINT = 'Non partagé par l’athlète'

export const NOT_SHARED_HOW_TO = 'L’athlète peut l’activer dans Social › Mon cercle › Mon coach.'

/** Aligné sur la fonction coach-invite-respond (functions/_coach/sharing-request.ts). */
export const SHARING_REQUEST_COOLDOWN_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export type SharingRequestStatus =
  | { kind: 'not_needed' }
  | { kind: 'available' }
  | { kind: 'pending'; requestedAt: Date; nextAt: Date }

type RequestSource = SharingSource & Pick<CoachClient, 'sharing_requested_at'>

/** Le coach peut-il (re)demander le partage à ce client ? */
export function sharingRequestStatus(relation: RequestSource | null, now: Date = new Date()): SharingRequestStatus {
  if (!relation || relation.status !== 'active') return { kind: 'not_needed' }
  const access = resolveCoachDataAccess(relation, false)
  if (access.bodyMetrics && access.nutrition) return { kind: 'not_needed' }
  const requestedAt = relation.sharing_requested_at ? new Date(relation.sharing_requested_at) : null
  if (!requestedAt || Number.isNaN(requestedAt.getTime())) return { kind: 'available' }
  const nextAt = new Date(requestedAt.getTime() + SHARING_REQUEST_COOLDOWN_DAYS * DAY_MS)
  return nextAt > now ? { kind: 'pending', requestedAt, nextAt } : { kind: 'available' }
}

/** Catégories encore masquées au coach, en clair. */
export function missingSharingLabel(access: CoachDataAccess): string | null {
  if (!access.bodyMetrics && !access.nutrition) return 'poids, mensurations et nutrition'
  if (!access.bodyMetrics) return 'poids et mensurations'
  if (!access.nutrition) return 'nutrition'
  return null
}

export type CoachSharingSummary = { active: number; full: number; partial: number; none: number }

/** Bandeau cockpit : combien de clients actifs partagent leurs données de santé. */
export function summarizeCoachSharing(relations: readonly SharingSource[]): CoachSharingSummary {
  const summary: CoachSharingSummary = { active: 0, full: 0, partial: 0, none: 0 }
  for (const relation of relations) {
    if (relation.status !== 'active') continue
    summary.active += 1
    const { bodyMetrics, nutrition } = resolveCoachDataAccess(relation, false)
    if (bodyMetrics && nutrition) summary.full += 1
    else if (bodyMetrics || nutrition) summary.partial += 1
    else summary.none += 1
  }
  return summary
}
