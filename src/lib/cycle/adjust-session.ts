/**
 * Prototype corrigé (relecture technique) : séance ajustée à la forme du jour. Ne lit jamais le cycle.
 * Garanties : aucune valeur n'augmente ; une séance ajustée est toujours plus légère que prévu
 * (sauf séries déjà à 1 rep ou 1 s et charges non renseignées) ; la prescription reste cohérente.
 */
export type AdjustLevel = 'light' | 'easy'
/** Même vocabulaire que `ExerciseKind` (progressive-overload.ts). */
export type AdjustKind = 'weighted' | 'bodyweight' | 'cardio' | 'timed' | 'loaded_timed' | 'band'
export type PlannedSet = {
  setIndex?: number
  setType?: string
  weightKg?: number | null
  reps?: number | null
  repsMax?: number | null
  targetPercent1rm?: number | null
  targetRpe?: number | null
  durationSeconds?: number | null
  distanceKm?: number | null
  distanceM?: number | null
}
export type AdjustOptions = {
  kind: AdjustKind
  equipment?: string | null
  /** Barre vide de la personne (15 ou 20 kg). */
  barKg?: number
  /** Superset : conserver toutes les séries. */
  keepSetCount?: boolean
}
export const ADJUST = {
  light: { load: 0.9, work: 0.9, sets: 1 },
  easy: { load: 0.8, work: 0.8, sets: 0.5 },
} as const
export const EMPTY_BAR_KG = 20
/** Au-delà de deux fois la baisse voulue (20 % / 40 %), on garde la charge et on réduit les reps. */
export const MAX_DROP_RATIO = 2

const positive = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

/** Même pas d'arrondi que warmup-sets.ts. */
export function loadStepKg(equipment?: string | null) {
  const value = equipment?.toLowerCase()
  return value === 'dumbbell' || value === 'kettlebell' ? 1 : 2.5
}

const floorTo = (value: number, step: number) => Math.floor(value / step + 1e-9) * step

/** Charge réduite, ou `null` si le matériel ne permet pas une baisse raisonnable. */
export function adjustLoad(weight: number, factor: number, equipment?: string | null, barKg = EMPTY_BAR_KG): number | null {
  const step = loadStepKg(equipment)
  const min = equipment?.toLowerCase() === 'barbell' ? barKg : step
  const next = Math.max(min, floorTo(weight * factor, step))
  const drop = (weight - next) / weight
  return drop > 0 && drop <= MAX_DROP_RATIO * (1 - factor) + 1e-9 ? next : null
}

export const adjustReps = (reps: number, factor: number) => Math.min(reps, Math.max(1, Math.floor(reps * factor + 1e-9)))

/** Pas de 5 s à partir de 30 s, de 1 s en dessous. Ne dépasse jamais la durée prévue. */
export function adjustDuration(seconds: number, factor: number) {
  const step = seconds >= 30 ? 5 : 1
  return Math.min(seconds, Math.max(1, floorTo(seconds * factor, step)))
}

function reduceWork<T extends PlannedSet>(set: T, factor: number): T {
  const next = { ...set }
  if (positive(set.reps)) next.reps = adjustReps(set.reps, factor)
  if (positive(set.repsMax)) next.repsMax = adjustReps(set.repsMax, factor)
  // set-prescription.ts refuse une borne haute qui ne dépasse pas les reps.
  if (positive(next.repsMax) && positive(next.reps) && next.repsMax <= next.reps) next.repsMax = null
  if (positive(set.durationSeconds)) next.durationSeconds = adjustDuration(set.durationSeconds, factor)
  // Durée et distance ensemble : réduire la seule durée imposerait une allure plus rapide.
  if (positive(set.distanceKm)) next.distanceKm = Math.min(set.distanceKm, Math.max(0.1, Math.floor(set.distanceKm * factor * 10 + 1e-9) / 10))
  if (positive(set.distanceM)) next.distanceM = Math.min(set.distanceM, Math.max(10, floorTo(set.distanceM * factor, 10)))
  return next
}

export function adjustSets<T extends PlannedSet>(sets: T[], level: AdjustLevel, options: AdjustOptions): T[] {
  const f = ADJUST[level]
  const working = sets.filter((s) => s.setType !== 'warmup').length
  const keep = options.keepSetCount ? working : Math.ceil(working * f.sets)
  let seen = 0
  return sets
    .filter((s) => s.setType === 'warmup' || (seen += 1) <= keep)
    .map((s, setIndex) => {
      const base = { ...s, ...(s.setIndex != null ? { setIndex } : {}) }
      const warmup = s.setType === 'warmup'
      const usesLoad = options.kind === 'weighted' || options.kind === 'loaded_timed'
      if (usesLoad) {
        if (!positive(s.weightKg)) {
          // Série en % du 1RM : la charge est calculée à l'écran, c'est donc le pourcentage qui baisse.
          if (positive(s.targetPercent1rm)) return { ...base, targetPercent1rm: Math.floor(s.targetPercent1rm * f.load + 1e-9), targetRpe: null }
          // Charge non renseignée : rien à calculer, l'écran affiche un conseil.
          return base
        }
        const weightKg = adjustLoad(s.weightKg, f.load, options.equipment, options.barKg)
        if (weightKg != null) return { ...base, weightKg, targetPercent1rm: null, targetRpe: null }
      }
      return warmup ? base : { ...reduceWork(base, f.work), targetRpe: null }
    })
}

/** EMOM : les cibles sont portées par l'exercice (`sets` est vide). */
export function adjustEmomTarget<T extends { targetReps?: number | null; targetWeightKg?: number | null }>(
  exercise: T, level: AdjustLevel, options: Omit<AdjustOptions, 'keepSetCount'>,
): T {
  const [set] = adjustSets([{ reps: exercise.targetReps, weightKg: exercise.targetWeightKg }], level, { ...options, keepSetCount: true })
  return { ...exercise, targetReps: set!.reps, targetWeightKg: set!.weightKg }
}
