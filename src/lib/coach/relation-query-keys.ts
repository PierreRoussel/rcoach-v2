/**
 * Caches React Query à invalider quand une relation coach ↔ athlète change
 * (acceptation, refus, départ). Sans cela, le plan coach reste affiché après
 * « Quitter » jusqu'au rechargement (audit P0-03).
 */
export const COACH_RELATION_QUERY_KEYS = [
  ['coach-invitations'],
  ['coach'],
  ['coach-programs'],
  ['athlete', 'coach-prescriptions'],
] as const
