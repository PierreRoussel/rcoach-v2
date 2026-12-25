import type { ExerciseKind } from '@/lib/workout/progressive-overload'
import { STANDARD_PLATES_KG } from '@/lib/workout/plate-calculator'
import { SET_REPS_MAX, SET_WEIGHT_MAX_KG } from '@/lib/workout/set-input-bounds'

/** Plus petit saut de charge réaliste : une paire des plus petits disques (2 × 1,25 kg). */
export const WEIGHT_STEP_KG = 2 * Math.min(...STANDARD_PLATES_KG)

export const REPS_STEP = 1

export type QuickAdjustField = 'weightKg' | 'reps'

/** Champs ajustables d'un geste selon le suivi de l'exercice (rien pour la durée). */
export function quickAdjustFields(kind: ExerciseKind, addedLoad = false): QuickAdjustField[] {
  switch (kind) {
    case 'bodyweight':
      return addedLoad ? ['weightKg', 'reps'] : ['reps']
    case 'band':
      return ['reps']
    case 'timed':
    case 'cardio':
      return []
    case 'loaded_timed':
      return ['weightKg']
    default:
      return ['weightKg', 'reps']
  }
}

/**
 * Nouvelle valeur après un appui ± : bornée (0 – max de saisie), arrondie au centième.
 * Retourne `null` si l'appui ne change rien (champ vide et « − », déjà au minimum…).
 */
export function stepSetValue(
  field: QuickAdjustField,
  current: number | null | undefined,
  direction: 1 | -1,
): number | null {
  const step = field === 'weightKg' ? WEIGHT_STEP_KG : REPS_STEP
  const max = field === 'weightKg' ? SET_WEIGHT_MAX_KG : SET_REPS_MAX
  if (current == null) {
    return direction > 0 ? step : null
  }
  const next = Math.round(Math.min(max, Math.max(0, current + direction * step)) * 100) / 100
  return next === current ? null : next
}

/** « 2,5 kg » / « 1 rep » — libellé des boutons. */
export function formatQuickAdjustStep(field: QuickAdjustField): string {
  return field === 'weightKg'
    ? `${WEIGHT_STEP_KG.toLocaleString('fr-FR')} kg`
    : `${REPS_STEP} rep`
}
