import { getExerciseTrackingKind, type ExerciseTrackingSource } from '@/lib/workout/exercise-tracking'

/** Spec workout-plate-1rm-calculator — barre 20 kg par défaut, option 15 kg, pas de colliers. */
export const DEFAULT_BAR_KG = 20
export const BAR_OPTIONS_KG = [20, 15] as const

/** Disques v1 : paires illimitées, répartition greedy par côté. */
export const STANDARD_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const

/** Équipements chargés avec des disques sur une barre. */
const BAR_EQUIPMENT = new Set(['barbell', 'ez_bar', 'trap_bar', 'smith_machine'])
const BAR_NAME_PATTERN = /\b(barbell|barre)\b/i

export type PlateSolution = {
  /** Disques d'un côté, du plus lourd au plus léger. */
  platesPerSide: number[]
  /** Charge réellement montée : barre + 2 × disques. */
  totalKg: number
  /** Écart cible − charge montée (≥ 0 sauf cible sous la barre). */
  remainderKg: number
  status: 'exact' | 'approx' | 'bar_only'
}

/** Centièmes de kg : évite les erreurs flottantes (1,25 kg = 125). */
function toCents(kg: number) {
  return Math.round(kg * 100)
}

/**
 * Répartition symétrique des disques pour atteindre `targetKg` avec une barre de `barKg`.
 * Meilleure approximation ≤ cible si la charge exacte est inatteignable.
 */
export function solvePlatesPerSide(
  targetKg: number,
  barKg: number = DEFAULT_BAR_KG,
  plates: readonly number[] = STANDARD_PLATES_KG,
): PlateSolution {
  const targetCents = toCents(targetKg)
  const barCents = toCents(barKg)

  if (!Number.isFinite(targetKg) || targetCents <= barCents) {
    return {
      platesPerSide: [],
      totalKg: barKg,
      remainderKg: Number.isFinite(targetKg) ? (targetCents - barCents) / 100 : 0,
      status: 'bar_only',
    }
  }

  // Par côté : moitié de l'écart, arrondie vers le bas au centième.
  let remainingPerSide = Math.floor((targetCents - barCents) / 2)
  const platesPerSide: number[] = []
  const sorted = [...plates].map(toCents).filter((plate) => plate > 0).sort((a, b) => b - a)

  for (const plate of sorted) {
    while (remainingPerSide >= plate) {
      platesPerSide.push(plate / 100)
      remainingPerSide -= plate
    }
  }

  const loadedCents = barCents + 2 * toCents(platesPerSide.reduce((sum, plate) => sum + plate, 0))
  const remainderCents = targetCents - loadedCents

  return {
    platesPerSide,
    totalKg: loadedCents / 100,
    remainderKg: remainderCents / 100,
    status: remainderCents === 0 ? 'exact' : 'approx',
  }
}

/** `1,25` plutôt que `1.25`. */
export function formatPlateKg(kg: number) {
  return String(Math.round(kg * 100) / 100).replace('.', ',')
}

/** `[20, 20, 10, 2.5]` → `2×20 · 1×10 · 1×2,5`. */
export function formatPlatesPerSideLabel(platesPerSide: readonly number[]) {
  const counts = new Map<number, number>()
  for (const plate of platesPerSide) {
    counts.set(plate, (counts.get(plate) ?? 0) + 1)
  }

  return [...counts.entries()]
    .sort(([a], [b]) => b - a)
    .map(([plate, count]) => `${count}×${formatPlateKg(plate)}`)
    .join(' · ')
}

/** Calculateur proposé seulement pour un exercice chargé à la barre (pas haltères, pas temps / PDC). */
export function isPlateCalculatorEligible(exercise: ExerciseTrackingSource): boolean {
  if (getExerciseTrackingKind(exercise) !== 'weighted') {
    return false
  }

  const equipment = exercise.equipment?.toLowerCase() ?? null
  if (equipment && BAR_EQUIPMENT.has(equipment)) {
    return true
  }

  return (equipment == null || equipment === 'other') && BAR_NAME_PATTERN.test(exercise.name)
}
