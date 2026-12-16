import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'
import { exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'

/**
 * Champs de prescription d'une série de modèle (import de séance, éditeur).
 * Bornes alignées sur les CHECK de `workout_template_sets`
 * (migration 1765725000000_session_import).
 */
export type SetPrescription = {
  repsMax?: number | null
  tempo?: string | null
  targetPercent1rm?: number | null
  isAmrap?: boolean
  distanceM?: number | null
}

export const REPS_MAX_RANGE = { min: 1, max: 999 } as const
export const PERCENT_1RM_RANGE = { min: 20, max: 110 } as const
export const DISTANCE_M_RANGE = { min: 1, max: 100_000 } as const
const TEMPO_PATTERN = /^[0-9X]{4}$/

export type SetPrescriptionErrors = Partial<
  Record<'repsMax' | 'tempo' | 'targetPercent1rm' | 'distanceM', string>
>

/** Majuscules + retire espaces/séparateurs (« 3-1-1-0 » → « 3110 »). */
export function normalizeTempoInput(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9X]/g, '').slice(0, 4)
}

export function isValidTempo(tempo: string | null | undefined): boolean {
  return tempo == null || tempo === '' || TEMPO_PATTERN.test(tempo)
}

function inRange(value: number, range: { min: number; max: number }) {
  return Number.isFinite(value) && value >= range.min && value <= range.max
}

export function validateSetPrescription(
  set: SetPrescription & { reps?: number | null },
): SetPrescriptionErrors {
  const errors: SetPrescriptionErrors = {}
  if (set.repsMax != null) {
    if (!Number.isInteger(set.repsMax) || !inRange(set.repsMax, REPS_MAX_RANGE)) {
      errors.repsMax = `Entre ${REPS_MAX_RANGE.min} et ${REPS_MAX_RANGE.max}.`
    } else if (set.reps != null && set.repsMax <= set.reps) {
      errors.repsMax = 'Doit dépasser le nombre de reps.'
    }
  }
  if (!isValidTempo(set.tempo)) {
    errors.tempo = '4 caractères : chiffres ou X (ex. 3010).'
  }
  if (set.targetPercent1rm != null && !inRange(set.targetPercent1rm, PERCENT_1RM_RANGE)) {
    errors.targetPercent1rm = `Entre ${PERCENT_1RM_RANGE.min} et ${PERCENT_1RM_RANGE.max} %.`
  }
  if (
    set.distanceM != null &&
    (!Number.isInteger(set.distanceM) || !inRange(set.distanceM, DISTANCE_M_RANGE))
  ) {
    errors.distanceM = `Entre ${DISTANCE_M_RANGE.min} et ${DISTANCE_M_RANGE.max} m.`
  }
  return errors
}

/**
 * Retire les valeurs qui violeraient les CHECK SQL (insert sûr).
 * Une fourchette dont la borne haute n'excède pas `reps` est abandonnée.
 */
export function sanitizeSetPrescription(
  set: SetPrescription & { reps?: number | null },
): SetPrescription {
  const errors = validateSetPrescription(set)
  return {
    repsMax: errors.repsMax ? null : (set.repsMax ?? null),
    tempo: errors.tempo || !set.tempo ? null : set.tempo,
    targetPercent1rm: errors.targetPercent1rm ? null : (set.targetPercent1rm ?? null),
    isAmrap: Boolean(set.isAmrap),
    distanceM: errors.distanceM ? null : (set.distanceM ?? null),
  }
}

export function hasSetPrescription(set: SetPrescription): boolean {
  return (
    set.repsMax != null ||
    Boolean(set.tempo) ||
    set.targetPercent1rm != null ||
    Boolean(set.isAmrap) ||
    set.distanceM != null
  )
}

function formatNumberFr(value: number) {
  return String(value).replace('.', ',')
}

export type SetTargetHints = {
  /** Sous la colonne charge : « 75 % 1RM ». */
  weight: string | null
  /** Sous la colonne reps : « 8–12 », « AMRAP », « 8–12 · AMRAP ». */
  reps: string | null
  /** Ligne secondaire alignée à droite : « Tempo 3010 », « 400 m ». */
  extras: string[]
}

function formatDistance(distanceM: number) {
  return distanceM >= 1000 && distanceM % 100 === 0
    ? `${formatNumberFr(distanceM / 1000)} km`
    : `${distanceM} m`
}

/** Cibles rangées par colonne (reps, charge) + ligne secondaire. */
export function formatSetTargetHints(
  set: SetPrescription & { reps?: number | null },
): SetTargetHints {
  const repsParts: string[] = []
  if (set.repsMax != null) {
    repsParts.push(set.reps != null ? `${set.reps}–${set.repsMax}` : `≤ ${set.repsMax}`)
  }
  if (set.isAmrap) {
    repsParts.push('AMRAP')
  }
  const extras: string[] = []
  if (set.tempo) {
    extras.push(`Tempo ${set.tempo}`)
  }
  if (set.distanceM != null) {
    extras.push(formatDistance(set.distanceM))
  }
  return {
    weight:
      set.targetPercent1rm != null ? `${formatNumberFr(set.targetPercent1rm)} % 1RM` : null,
    reps: repsParts.length > 0 ? repsParts.join(' · ') : null,
    extras,
  }
}

/** Champ numérique optionnel : '' → null, sinon nombre (NaN → null). */
export function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.')
  if (trimmed === '') {
    return null
  }
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

/** Charge suggérée = 1RM × % arrondie au pas (2,5 kg par défaut). */
export function weightFromPercent1rm(
  oneRepMaxKg: number,
  percent: number,
  stepKg = 2.5,
): number | null {
  if (!(oneRepMaxKg > 0) || !(percent > 0)) {
    return null
  }
  const raw = (oneRepMaxKg * percent) / 100
  return Math.round(raw / stepKg) * stepKg
}

type HistoryWorkout = {
  workout_exercises: Array<{
    /** Équipement de la ligne (repli : équipement catalogue). */
    equipment?: string | null
    exercise: { id: string; equipment?: string | null } | null
    sets: Array<{ weight_kg: number | null; reps: number | null; set_type: string }>
  }>
}

/**
 * Meilleur 1RM estimé (Epley) par instance (`exerciseInstanceKey`), sur séries de travail ≤ 12 reps.
 * Un 1RM barre ne s'applique jamais aux haltères.
 */
export function bestEstimatedOneRepMaxByExercise(
  workouts: HistoryWorkout[] | null | undefined,
): Map<string, number> {
  const best = new Map<string, number>()
  for (const workout of workouts ?? []) {
    for (const entry of workout.workout_exercises) {
      const exerciseId = entry.exercise?.id
      if (!exerciseId) continue
      const instanceKey = exerciseInstanceKey(
        exerciseId,
        entry.equipment ?? entry.exercise?.equipment,
      )
      for (const set of entry.sets) {
        if (set.set_type === 'warmup') continue
        if (!set.weight_kg || set.weight_kg <= 0 || !set.reps || set.reps <= 0) continue
        if (set.reps > 12) continue
        const oneRm = estimateOneRepMax(set.weight_kg, set.reps)
        if (oneRm > (best.get(instanceKey) ?? 0)) {
          best.set(instanceKey, oneRm)
        }
      }
    }
  }
  return best
}

export type Percent1rmPrefillPatch = {
  exerciseIndex: number
  setIndex: number
  weightKg: number
}

/** Séries non validées, sans charge, avec % 1RM et 1RM connu → charge suggérée. */
export function buildPercent1rmPrefillPatches(
  exercises: Array<{
    exerciseId: string
    equipment?: string | null
    sets: Array<
      { setIndex: number; weightKg: number | null; completedAt: string | null } & SetPrescription
    >
  }>,
  oneRmByInstance: Map<string, number>,
): Percent1rmPrefillPatch[] {
  const patches: Percent1rmPrefillPatch[] = []
  exercises.forEach((exercise, exerciseIndex) => {
    const oneRm = oneRmByInstance.get(exerciseInstanceKey(exercise.exerciseId, exercise.equipment))
    if (!oneRm) return
    for (const set of exercise.sets) {
      if (set.completedAt || set.weightKg != null || set.targetPercent1rm == null) continue
      const weightKg = weightFromPercent1rm(oneRm, set.targetPercent1rm)
      if (weightKg != null && weightKg > 0) {
        patches.push({ exerciseIndex, setIndex: set.setIndex, weightKg })
      }
    }
  })
  return patches
}
