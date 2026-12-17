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
