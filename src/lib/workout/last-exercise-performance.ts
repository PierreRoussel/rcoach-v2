import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'

export type LastPerformanceExerciseRow = {
  equipment?: string | null
  exercise?: {
    equipment?: string | null
  } | null
}

/**
 * Appareil effectif d'une ligne historique : équipement d'instance (post
 * muscle-equipment) puis fallback catalogue (lignes legacy / schema stripped).
 */
export function resolveHistoricalLineEquipment(
  row: LastPerformanceExerciseRow,
): string {
  return normalizeInstanceEquipment(row.equipment ?? row.exercise?.equipment)
}

/**
 * Choisit la séance de référence pour la surcharge progressive.
 * Préfère le même appareil ; si aucune ligne n'expose d'équipement d'instance
 * (historique pré-migration / fallback GraphQL), reprend le comportement
 * « dernier workout pour cet exercice ».
 */
export function pickLastExercisePerformanceRow<T extends LastPerformanceExerciseRow>(
  rows: readonly T[],
  requestedEquipment?: string | null,
): T | null {
  if (rows.length === 0) {
    return null
  }

  if (requestedEquipment == null || requestedEquipment.trim() === '') {
    return rows[0] ?? null
  }

  const wanted = normalizeInstanceEquipment(requestedEquipment)
  const exact = rows.find(
    (row) => resolveHistoricalLineEquipment(row) === wanted,
  )
  if (exact) {
    return exact
  }

  const anyLineEquipment = rows.some(
    (row) => row.equipment != null && String(row.equipment).trim() !== '',
  )
  if (!anyLineEquipment) {
    return rows[0] ?? null
  }

  return null
}
