/**
 * Calculs purs du récap de fin de séance (écran Bento + stories de partage).
 *
 * Tout est exprimé en secondes depuis le début de la séance. Aucune dépendance UI :
 * le module est testé en Vitest (`recap-metrics.test.ts`).
 */
import type { PersonalRecordHit } from '@/lib/stats/personal-records'
import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'
import { exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'
import { formatDurationClock } from '@/lib/workout/format-set-performance'

// ---------------------------------------------------------------------------
// Types d'entrée
// ---------------------------------------------------------------------------

export type RecapSetInput = {
  weightKg: number | null
  reps: number | null
  durationSeconds?: number | null
  setType?: string | null
  /** ISO — null pour les anciennes séances / imports. */
  completedAt?: string | null
}

export type RecapExerciseInput = {
  /** Clé d'instance (exercice + matériel) utilisée pour l'historique. */
  key: string
  exerciseId: string
  name: string
  sets: RecapSetInput[]
}

export type RecapWorkoutInput = {
  id?: string
  title: string
  startedAt: string
  endedAt: string
  sessionMode?: 'circuit' | 'emom' | string | null
  templateId?: string | null
  exercises: RecapExerciseInput[]
}

/** Séance de l'historique, déjà ramenée au même format. */
export type RecapHistoryWorkout = RecapWorkoutInput & { id: string }

export type HeartRateSamplePoint = {
  /** Secondes depuis le début de la séance. */
  t: number
  bpm: number
}

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

export const RECAP_SCALE_MAX = 21
export const DEFAULT_SET_SECONDS_PER_REP = 3
export const BODYWEIGHT_INTENSITY = 0.6
export const DEFAULT_MAX_HEART_RATE = 190
/** k par défaut de la Charge (séance médiane ≈ 20 séries × 8 rép. × 0,7²). */
export const DEFAULT_LOAD_K = 78 / Math.LN2
/** k de l'Effort : TRIMP d'Edwards médian d'une séance de musculation ≈ 100. */
export const DEFAULT_EFFORT_K = 100 / Math.LN2
export const MIN_WEAR_SAMPLES = 10

const DAY_MS = 86_400_000

// ---------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function toMs(iso: string) {
  return new Date(iso).getTime()
}

export function isWorkSet(set: RecapSetInput) {
  if (set.setType === 'warmup') {
    return false
  }
  return (set.reps != null && set.reps > 0) || (set.durationSeconds != null && set.durationSeconds > 0)
}

export function setTonnage(set: RecapSetInput) {
  if (set.weightKg == null || set.reps == null) {
    return 0
  }
  return Math.max(0, set.weightKg * set.reps)
}

/** Durée de travail estimée d'une série (3 s par rép., ou la durée saisie). */
export function setWorkSeconds(set: RecapSetInput) {
  if (set.durationSeconds != null && set.durationSeconds > 0) {
    return set.durationSeconds
  }
  if (set.reps != null && set.reps > 0) {
    return set.reps * DEFAULT_SET_SECONDS_PER_REP
  }
  return DEFAULT_SET_SECONDS_PER_REP
}

/** Opacité de l'or selon l'intensité (0,28 → 1). */
export function goldOpacity(intensity: number) {
  return Math.round((0.28 + clamp((intensity - 0.4) / 0.56, 0, 1) * 0.72) * 100) / 100
}

export function workoutDurationSeconds(workout: Pick<RecapWorkoutInput, 'startedAt' | 'endedAt'>) {
  return Math.max(60, Math.round((toMs(workout.endedAt) - toMs(workout.startedAt)) / 1000))
}

// ---------------------------------------------------------------------------
// Intensité / 1RM historique
// ---------------------------------------------------------------------------

/** Meilleur 1RM estimé par exercice, sur les séances strictement antérieures. */
export function buildHistoricalMaxes(
  history: RecapHistoryWorkout[],
  before: string,
  excludeId?: string,
): Map<string, number> {
  const limit = toMs(before)
  const maxes = new Map<string, number>()

  for (const workout of history) {
    if (workout.id === excludeId || toMs(workout.startedAt) >= limit) {
      continue
    }
    for (const exercise of workout.exercises) {
      for (const set of exercise.sets) {
        if (!isWorkSet(set) || set.weightKg == null || set.weightKg <= 0 || !set.reps) {
          continue
        }
        const oneRm = estimateOneRepMax(set.weightKg, set.reps)
        maxes.set(exercise.key, Math.max(maxes.get(exercise.key) ?? 0, oneRm))
      }
    }
  }

  return maxes
}

/**
 * Intensité d'une série : poids / 1RM estimé (meilleur historique ou, à défaut,
 * meilleure série de la séance), bornée entre 0,3 et 1. Poids du corps / durée : 60 %.
 */
export function setIntensity(set: RecapSetInput, oneRepMax: number | undefined) {
  if (set.weightKg == null || set.weightKg <= 0 || !oneRepMax || oneRepMax <= 0) {
    return BODYWEIGHT_INTENSITY
  }
  return clamp(set.weightKg / oneRepMax, 0.3, 1)
}

function exerciseReferenceMax(
  exercise: RecapExerciseInput,
  historicalMaxes: Map<string, number>,
) {
  const historical = historicalMaxes.get(exercise.key) ?? 0
  let session = 0
  for (const set of exercise.sets) {
    if (isWorkSet(set) && set.weightKg && set.reps) {
      session = Math.max(session, estimateOneRepMax(set.weightKg, set.reps))
    }
  }
  return Math.max(historical, session) || undefined
}

// ---------------------------------------------------------------------------
// Chronologie des séries
// ---------------------------------------------------------------------------

export type TimedSet = {
  exerciseIndex: number
  setIndex: number
  /** Début du travail (s). */
  t0: number
  /** Fin du travail = completed_at (s). */
  t1: number
  tonnage: number
  reps: number
  intensity: number
  isRecord: boolean
}

export type SetTimeline = {
  sets: TimedSet[]
  durationSeconds: number
  /** false → répartition régulière (repli, anciennes séances). */
  hasTimestamps: boolean
}

export function buildSetTimeline(
  workout: RecapWorkoutInput,
  options: {
    historicalMaxes?: Map<string, number>
    /** Clés « exerciseIndex:setIndex » des séries record. */
    recordSetKeys?: Set<string>
  } = {},
): SetTimeline {
  const durationSeconds = workoutDurationSeconds(workout)
  const start = toMs(workout.startedAt)
  const maxes = options.historicalMaxes ?? new Map<string, number>()
  const records = options.recordSetKeys ?? new Set<string>()

  const flat: Array<{
    exerciseIndex: number
    setIndex: number
    set: RecapSetInput
    reference: number | undefined
  }> = []

  workout.exercises.forEach((exercise, exerciseIndex) => {
    const reference = exerciseReferenceMax(exercise, maxes)
    exercise.sets.forEach((set, setIndex) => {
      if (isWorkSet(set)) {
        flat.push({ exerciseIndex, setIndex, set, reference })
      }
    })
  })

  const hasTimestamps =
    flat.length > 0 && flat.every(({ set }) => set.completedAt != null && !Number.isNaN(toMs(set.completedAt)))

  const sets: TimedSet[] = flat.map(({ exerciseIndex, setIndex, set, reference }, order) => {
    const work = setWorkSeconds(set)
    let t1: number
    if (hasTimestamps) {
      t1 = clamp((toMs(set.completedAt as string) - start) / 1000, 0, durationSeconds)
    } else {
      // Repli : séries réparties à intervalles réguliers sur la durée.
      t1 = ((order + 1) / (flat.length + 1)) * durationSeconds + work / 2
      t1 = clamp(t1, work, durationSeconds)
    }
    const t0 = Math.max(0, t1 - work)
    return {
      exerciseIndex,
      setIndex,
      t0,
      t1: Math.max(t1, t0 + 1),
      tonnage: setTonnage(set),
      reps: set.reps ?? 0,
      intensity: setIntensity(set, reference),
      isRecord: records.has(`${exerciseIndex}:${setIndex}`),
    }
  })

  sets.sort((left, right) => left.t0 - right.t0)

  return { sets, durationSeconds, hasTimestamps }
}

/** Travail effectué dans la fenêtre [a, b[ (s). */
export function workInWindow(timeline: SetTimeline, a: number, b: number) {
  let seconds = 0
  let tonnage = 0
  let intensity = 0
  let isRecord = false

  for (const set of timeline.sets) {
    const overlap = Math.max(0, Math.min(b, set.t1) - Math.max(a, set.t0))
    if (overlap <= 0) {
      continue
    }
    seconds += overlap
    tonnage += (set.tonnage * overlap) / (set.t1 - set.t0)
    intensity = Math.max(intensity, set.intensity)
    if (set.isRecord) {
      isRecord = true
    }
  }

  return { seconds, tonnage, intensity, isRecord }
}

// ---------------------------------------------------------------------------
// Charge / Effort sur 21
// ---------------------------------------------------------------------------

/** Σ(reps × intensité²) — pour une série en temps, reps ≈ durée / 3 s. */
export function computeLoadRaw(timeline: SetTimeline) {
  return timeline.sets.reduce((sum, set) => {
    const reps = set.reps > 0 ? set.reps : (set.t1 - set.t0) / DEFAULT_SET_SECONDS_PER_REP
    return sum + reps * set.intensity * set.intensity
  }, 0)
}

export function scoreOn21(raw: number, k: number) {
  if (raw <= 0 || k <= 0) {
    return 0
  }
  return Math.round(RECAP_SCALE_MAX * (1 - Math.exp(-raw / k)) * 10) / 10
}

/** k tel que la séance médiane donne 10,5 (fixe si moins de 5 séances). */
export function calibrateK(historyRaw: number[], fallback: number) {
  const values = historyRaw.filter((value) => value > 0).sort((a, b) => a - b)
  if (values.length < 5) {
    return fallback
  }
  const middle = Math.floor(values.length / 2)
  const median =
    values.length % 2 === 0 ? (values[middle - 1] + values[middle]) / 2 : values[middle]
  return median / Math.LN2
}

/** TRIMP d'Edwards : Σ minutes en zone × coefficient (1 à 5). */
export function edwardsTrimp(zoneMinutes: number[]) {
  return zoneMinutes.reduce((sum, minutes, zone) => sum + minutes * (zone + 1), 0)
}

/** Score Effort /21 depuis la FC par minute (même calcul que la séance courante). */
export function effortScoreFromPerMinute(perMinute: number[], maxHeartRate: number) {
  return scoreOn21(edwardsTrimp(zoneMinutesFromPerMinute(perMinute, maxHeartRate)), DEFAULT_EFFORT_K)
}

export type HeartRateHistoryEntry = {
  workoutId: string
  startedAt: string
  perMinute: number[]
  /** FC max de référence figée à la séance (P1-08) ; absente → FC max actuelle. */
  maxHeartRate?: number
}

/**
 * Moyenne de l'Effort des séances avec FC des 4 semaines précédant `startedAt`
 * (séance courante exclue). null si aucune séance exploitable.
 */
export function averageEffortLastFourWeeks(
  entries: HeartRateHistoryEntry[],
  current: { id?: string; startedAt: string },
  maxHeartRate: number,
) {
  const end = toMs(current.startedAt)
  const start = end - 28 * DAY_MS
  const scores = entries
    .filter((entry) => {
      const at = toMs(entry.startedAt)
      return entry.workoutId !== current.id && at >= start && at < end
    })
    .filter((entry) => hasWearData({ avgBpm: 0, maxBpm: 0, perMinute: entry.perMinute }))
    .map((entry) => effortScoreFromPerMinute(entry.perMinute, entry.maxHeartRate ?? maxHeartRate))
  if (scores.length === 0) {
    return null
  }
  return scores.reduce((a, b) => a + b, 0) / scores.length
}

export type LevelKey = 'light' | 'moderate' | 'high'

export function levelOf(score: number): LevelKey {
  if (score < 7) {
    return 'light'
  }
  // Seuil haut à 13,5 : aligné sur la maquette (13,6 = « Charge élevée »).
  if (score < 13.5) {
    return 'moderate'
  }
  return 'high'
}

export function levelLabel(kind: 'effort' | 'load', score: number) {
  const level = levelOf(score)
  if (kind === 'effort') {
    return level === 'light' ? 'Effort léger' : level === 'moderate' ? 'Effort modéré' : 'Effort élevé'
  }
  return level === 'light' ? 'Charge légère' : level === 'moderate' ? 'Charge modérée' : 'Charge élevée'
}

// ---------------------------------------------------------------------------
// Fréquence cardiaque
// ---------------------------------------------------------------------------

export function zoneBounds(maxHeartRate: number) {
  return [0.6, 0.7, 0.8, 0.9].map((ratio) => Math.round(maxHeartRate * ratio))
}

/** Index de zone 0..4 (Z1 < 60 %, Z2 60–70, Z3 70–80, Z4 80–90, Z5 > 90 %). */
export function zoneOf(bpm: number, maxHeartRate: number) {
  const bounds = zoneBounds(maxHeartRate)
  const index = bounds.findIndex((bound) => bpm < bound)
  return index === -1 ? 4 : index
}

export function maxHeartRateFromAge(age: number | null | undefined) {
  if (age == null || !Number.isFinite(age) || age < 10 || age > 100) {
    return DEFAULT_MAX_HEART_RATE
  }
  return Math.round(220 - age)
}

export const MIN_MANUAL_MAX_HEART_RATE = 100
export const MAX_MANUAL_MAX_HEART_RATE = 240

export function isValidManualMaxHeartRate(value: number | null | undefined): value is number {
  return (
    value != null &&
    Number.isFinite(value) &&
    value >= MIN_MANUAL_MAX_HEART_RATE &&
    value <= MAX_MANUAL_MAX_HEART_RATE
  )
}

export type MaxHeartRateSource = 'manual' | 'age' | 'default'

/**
 * FC max utilisée pour les zones : saisie manuelle > 220 − âge > 190 par défaut.
 * L'âge est approximé par `année courante − année de naissance`.
 */
export function resolveMaxHeartRate(
  input: {
    manualMaxHeartRate?: number | null
    birthYear?: number | null
  } | null | undefined,
  now: Date = new Date(),
): { maxHeartRate: number; source: MaxHeartRateSource } {
  if (isValidManualMaxHeartRate(input?.manualMaxHeartRate)) {
    return { maxHeartRate: Math.round(input.manualMaxHeartRate), source: 'manual' }
  }
  const birthYear = input?.birthYear
  if (birthYear != null && Number.isFinite(birthYear)) {
    const age = now.getFullYear() - birthYear
    if (age >= 10 && age <= 100) {
      return { maxHeartRate: maxHeartRateFromAge(age), source: 'age' }
    }
  }
  return { maxHeartRate: DEFAULT_MAX_HEART_RATE, source: 'default' }
}

/** FC moyenne par minute (null = minute sans échantillon, comblée par la précédente). */
export function heartRatePerMinute(samples: HeartRateSamplePoint[], durationSeconds: number) {
  const minutes = Math.max(1, Math.ceil(durationSeconds / 60))
  const sums = new Array<number>(minutes).fill(0)
  const counts = new Array<number>(minutes).fill(0)

  for (const sample of samples) {
    if (sample.t < 0 || sample.bpm <= 0) {
      continue
    }
    const index = Math.min(minutes - 1, Math.floor(sample.t / 60))
    sums[index] += sample.bpm
    counts[index] += 1
  }

  const result: number[] = []
  let previous = 0
  for (let index = 0; index < minutes; index += 1) {
    if (counts[index] > 0) {
      previous = Math.round(sums[index] / counts[index])
    }
    result.push(previous)
  }

  // Minutes de tête sans échantillon : on prend la première valeur connue.
  const first = result.find((value) => value > 0) ?? 0
  return result.map((value) => (value > 0 ? value : first))
}

export function zoneMinutesFromPerMinute(perMinute: number[], maxHeartRate: number) {
  const zones = [0, 0, 0, 0, 0]
  for (const bpm of perMinute) {
    if (bpm > 0) {
      zones[zoneOf(bpm, maxHeartRate)] += 1
    }
  }
  return zones
}

export function samplesFromIso(
  samples: Array<{ time: string; bpm: number }>,
  startedAt: string,
): HeartRateSamplePoint[] {
  const start = toMs(startedAt)
  return samples
    .map((sample) => ({ t: (toMs(sample.time) - start) / 1000, bpm: sample.bpm }))
    .filter((sample) => Number.isFinite(sample.t) && sample.t >= 0)
}

// ---------------------------------------------------------------------------
// Séries de points (DotTimeline)
// ---------------------------------------------------------------------------

export type TonnageMinutePoint = {
  cumulative: number
  hasWork: boolean
  isRecord: boolean
}

/** Tonnage cumulé à la fin de chaque minute. */
export function cumulativeTonnageByMinute(timeline: SetTimeline): TonnageMinutePoint[] {
  const minutes = Math.max(1, Math.ceil(timeline.durationSeconds / 60))
  const points: TonnageMinutePoint[] = []
  let cumulative = 0
  for (let minute = 0; minute < minutes; minute += 1) {
    const window = workInWindow(timeline, minute * 60, minute * 60 + 60)
    cumulative += window.tonnage
    points.push({
      cumulative,
      hasWork: window.seconds > 0,
      isRecord: window.isRecord,
    })
  }
  return points
}

// ---------------------------------------------------------------------------
// Sous charge vs repos
// ---------------------------------------------------------------------------

export type WorkRestCell = { hasWork: boolean; intensity: number; isRecord: boolean }

export function workRestCells(timeline: SetTimeline, cellSeconds = 30): WorkRestCell[] {
  const count = Math.max(1, Math.ceil(timeline.durationSeconds / cellSeconds))
  const cells: WorkRestCell[] = []
  for (let index = 0; index < count; index += 1) {
    const window = workInWindow(timeline, index * cellSeconds, (index + 1) * cellSeconds)
    cells.push({ hasWork: window.seconds > 0, intensity: window.intensity, isRecord: window.isRecord })
  }
  return cells
}

export function timeUnderLoadSeconds(timeline: SetTimeline) {
  return Math.round(timeline.sets.reduce((sum, set) => sum + (set.t1 - set.t0), 0))
}

/** Moyenne des écarts entre deux séries consécutives du même exercice (s). */
export function averageRestSeconds(timeline: SetTimeline) {
  const byExercise = new Map<number, TimedSet[]>()
  for (const set of timeline.sets) {
    const list = byExercise.get(set.exerciseIndex) ?? []
    list.push(set)
    byExercise.set(set.exerciseIndex, list)
  }

  const gaps: number[] = []
  for (const list of byExercise.values()) {
    list.sort((a, b) => a.t0 - b.t0)
    for (let index = 1; index < list.length; index += 1) {
      const gap = list[index].t0 - list[index - 1].t1
      if (gap > 0) {
        gaps.push(gap)
      }
    }
  }

  if (gaps.length === 0) {
    return null
  }
  return Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length)
}

// ---------------------------------------------------------------------------
// Historique : tonnage, progression, record
// ---------------------------------------------------------------------------

export function workoutTonnage(workout: RecapWorkoutInput) {
  return workout.exercises.reduce(
    (sum, exercise) =>
      sum + exercise.sets.reduce((inner, set) => inner + (isWorkSet(set) ? setTonnage(set) : 0), 0),
    0,
  )
}

function sameSessionKind(left: RecapWorkoutInput, right: RecapWorkoutInput) {
  if (left.templateId && right.templateId) {
    return left.templateId === right.templateId
  }
  return left.title.trim().toLowerCase() === right.title.trim().toLowerCase()
}

/** Séances précédentes du même modèle (ou du même nom), de la plus ancienne à la plus récente. */
export function previousSameSessions(workout: RecapWorkoutInput, history: RecapHistoryWorkout[]) {
  const start = toMs(workout.startedAt)
  return history
    .filter(
      (entry) =>
        entry.id !== workout.id && toMs(entry.startedAt) < start && sameSessionKind(entry, workout),
    )
    .sort((a, b) => toMs(a.startedAt) - toMs(b.startedAt))
}

export function percentChange(current: number, previous: number) {
  if (previous <= 0) {
    return null
  }
  return Math.round(((current - previous) / previous) * 100)
}

export type ExerciseProgression = { key: string; name: string; changePct: number }

/** Variation de tonnage par exercice par rapport à la dernière fois. */
export function exerciseProgressions(
  workout: RecapWorkoutInput,
  history: RecapHistoryWorkout[],
): ExerciseProgression[] {
  const start = toMs(workout.startedAt)
  const sorted = history
    .filter((entry) => entry.id !== workout.id && toMs(entry.startedAt) < start)
    .sort((a, b) => toMs(b.startedAt) - toMs(a.startedAt))

  const result: ExerciseProgression[] = []
  // Deux lignes identiques : chacune comparée à la ligne de même rang la dernière fois.
  const rankByKey = new Map<string, number>()
  for (const exercise of workout.exercises) {
    const rank = rankByKey.get(exercise.key) ?? 0
    rankByKey.set(exercise.key, rank + 1)
    const current = exercise.sets.reduce((sum, set) => sum + (isWorkSet(set) ? setTonnage(set) : 0), 0)
    if (current <= 0) {
      continue
    }
    for (const entry of sorted) {
      const previous = entry.exercises.filter((candidate) => candidate.key === exercise.key)[rank]
      if (!previous) {
        continue
      }
      const previousTonnage = previous.sets.reduce(
        (sum, set) => sum + (isWorkSet(set) ? setTonnage(set) : 0),
        0,
      )
      const change = percentChange(current, previousTonnage)
      if (change != null) {
        result.push({
          key: rank === 0 ? exercise.key : `${exercise.key}#${rank}`,
          name: exercise.name,
          changePct: change,
        })
      }
      break
    }
  }
  return result
}

/** Unité dans laquelle se lit une performance : charge, reps sans charge ou durée. */
export type PerformanceUnit = 'kg' | 'reps' | 'seconds'

function performanceIn(unit: PerformanceUnit, set: RecapSetInput): number {
  if (!isWorkSet(set)) return 0
  const isLoaded = (set.weightKg ?? 0) > 0
  if (unit === 'kg') return isLoaded ? set.weightKg! : 0
  if (isLoaded) return 0
  if (unit === 'reps') return set.reps ?? 0
  return (set.reps ?? 0) > 0 ? 0 : (set.durationSeconds ?? 0)
}

/** Meilleure performance par mois glissant sur 6 mois (escalier), séance incluse. */
export function monthlyMaxSteps(
  exerciseKey: string,
  workout: RecapWorkoutInput,
  history: RecapHistoryWorkout[],
  unit: PerformanceUnit = 'kg',
  months = 6,
) {
  const end = toMs(workout.startedAt)
  const begin = end - months * 30 * DAY_MS
  const buckets = new Array<number>(months + 1).fill(0)

  const all = [...history.filter((entry) => entry.id !== workout.id), workout as RecapHistoryWorkout]
  for (const entry of all) {
    const time = toMs(entry.startedAt)
    if (time < begin || time > end) {
      continue
    }
    const bucket = Math.min(months, Math.floor((time - begin) / (30 * DAY_MS)))
    for (const exercise of entry.exercises) {
      if (exercise.key !== exerciseKey) {
        continue
      }
      for (const set of exercise.sets) {
        buckets[bucket] = Math.max(buckets[bucket], performanceIn(unit, set))
      }
    }
  }

  // Max courant : l'escalier ne redescend jamais, les mois vides gardent la valeur.
  const steps: number[] = []
  let running = 0
  for (const value of buckets) {
    running = Math.max(running, value)
    steps.push(running)
  }
  const firstKnown = steps.find((value) => value > 0) ?? 0
  return steps.map((value) => (value > 0 ? value : firstKnown))
}

// ---------------------------------------------------------------------------
// Modèle complet
// ---------------------------------------------------------------------------

export type RecapPerformance = {
  name: string
  /** null pour une série sans charge. */
  weightKg: number | null
  reps: number | null
  durationSeconds: number | null
  /** La charge est un lest ajouté au poids du corps. */
  isAddedLoad?: boolean
}

export type RecapRecord = RecapPerformance & {
  exerciseKey: string
  /** Écart avec l'ancien meilleur, dans l'unité du record ; null si première fois. */
  delta: number | null
}

export function performanceUnit(
  performance: Pick<RecapPerformance, 'weightKg' | 'reps'>,
): PerformanceUnit {
  if (performance.weightKg != null) return 'kg'
  return performance.reps != null ? 'reps' : 'seconds'
}

export type RecapModel = {
  title: string
  startedAt: string
  endedAt: string
  isEmom: boolean
  hasWear: boolean
  durationSeconds: number
  tonnageKg: number
  setsCount: number
  repsCount: number
  kcal: number
  heart: null | {
    avgBpm: number
    maxBpm: number
    perMinute: number[]
    zoneMinutes: number[]
    zoneBounds: number[]
    maxHeartRate: number
    minutesZone3Plus: number
  }
  /** Moyenne/max FC sans série exploitable (< 10 échantillons). */
  heartSummary: null | { avgBpm: number; maxBpm: number }
  load: { score: number; deltaVsAverage: number | null }
  effort: null | { score: number; deltaVsAverage: number | null }
  tonnageHistory: number[]
  tonnageChange: null | { pct: number; previousDate: string }
  density: { value: number; unit: 'kg/min' | 'séries/min' }
  densityBars: Array<{ name: string; tonnage: number; intensity: number }>
  timeline: SetTimeline
  tonnageMinutes: TonnageMinutePoint[]
  workRest: {
    cells: WorkRestCell[]
    timeUnderLoadSeconds: number
    restSeconds: number
    averageRestSeconds: number | null
    perExercise: Array<{ name: string; sets: number; timeUnderLoadSeconds: number }>
  }
  records: RecapRecord[]
  bestRecord: RecapRecord | null
  bestSet: null | RecapPerformance
  recordSteps: number[]
  progressions: ExerciseProgression[]
  muscles: Array<{ key: string; label: string; pct: number }>
}

export const MUSCLE_LABELS: Record<string, string> = {
  chest: 'Pectoraux',
  abs: 'Abdos',
  shoulders: 'Épaules',
  biceps: 'Biceps',
  triceps: 'Triceps',
  back: 'Dos',
  glutes: 'Fessiers',
  legs: 'Jambes',
  forearms: 'Avant-bras',
  calves: 'Mollets',
}

export type BuildRecapModelInput = {
  workout: RecapWorkoutInput
  history: RecapHistoryWorkout[]
  /** Records détectés (même source que l'ancien récap). */
  records: Array<
    Pick<PersonalRecordHit, 'exerciseId' | 'weightKg' | 'reps'> &
      Partial<Pick<PersonalRecordHit, 'equipment' | 'durationSeconds' | 'previousBest' | 'isAddedLoad'>>
  >
  bodyIntensities: Record<string, number>
  kcal: number
  heartRate?: null | {
    avgBpm: number
    maxBpm: number
    samples?: HeartRateSamplePoint[]
    /** Série déjà agrégée (relecture depuis workout_heart_rate). */
    perMinute?: number[]
  }
  maxHeartRate?: number
  /** FC des séances passées (workout_heart_rate) pour la comparaison Effort. */
  heartRateHistory?: HeartRateHistoryEntry[]
  /** Séance allégée : aucune comparaison avec les séances complètes. */
  adjusted?: boolean
}

export function hasWearData(heartRate: BuildRecapModelInput['heartRate']) {
  if (!heartRate) {
    return false
  }
  if (heartRate.samples && heartRate.samples.length >= MIN_WEAR_SAMPLES) {
    return true
  }
  return (heartRate.perMinute?.filter((value) => value > 0).length ?? 0) >= MIN_WEAR_SAMPLES
}

function loadRawFor(workout: RecapWorkoutInput, history: RecapHistoryWorkout[]) {
  const maxes = buildHistoricalMaxes(history, workout.startedAt, workout.id)
  return computeLoadRaw(buildSetTimeline(workout, { historicalMaxes: maxes }))
}

export function buildRecapModel(input: BuildRecapModelInput): RecapModel {
  const { workout, history } = input
  const maxHeartRate = input.maxHeartRate ?? DEFAULT_MAX_HEART_RATE
  const historicalMaxes = buildHistoricalMaxes(history, workout.startedAt, workout.id)

  // Records → séries record (meilleure série correspondante de l'exercice).
  const recordSetKeys = new Set<string>()
  const records: RecapRecord[] = []
  for (const hit of input.records) {
    // Rattachement par instance (Squat barre ≠ Squat haltères) ; repli mouvement seul.
    const hitKey = exerciseInstanceKey(hit.exerciseId, hit.equipment)
    const byInstance = workout.exercises.findIndex((exercise) => exercise.key === hitKey)
    const exerciseIndex =
      byInstance !== -1
        ? byInstance
        : workout.exercises.findIndex((exercise) => exercise.exerciseId === hit.exerciseId)
    if (exerciseIndex === -1) {
      continue
    }
    const exercise = workout.exercises[exerciseIndex]
    const unit = performanceUnit(hit)
    const value = hit.weightKg ?? hit.reps ?? hit.durationSeconds ?? 0
    const setIndex = exercise.sets.findIndex(
      (set) =>
        performanceIn(unit, set) === value && (unit !== 'kg' || set.reps === hit.reps),
    )
    if (setIndex !== -1) {
      recordSetKeys.add(`${exerciseIndex}:${setIndex}`)
    }
    // L'historique complet, lu avec les records, prime sur les séances en cache.
    const previousBest =
      hit.previousBest !== undefined
        ? (hit.previousBest ?? 0)
        : Math.max(
            0,
            ...history
              .filter(
                (entry) =>
                  entry.id !== workout.id && toMs(entry.startedAt) < toMs(workout.startedAt),
              )
              .flatMap((entry) => entry.exercises)
              .filter((candidate) => candidate.key === exercise.key)
              .flatMap((candidate) => candidate.sets.map((set) => performanceIn(unit, set))),
          )
    records.push({
      exerciseKey: exercise.key,
      name: exercise.name,
      weightKg: hit.weightKg,
      reps: hit.reps,
      durationSeconds: hit.durationSeconds ?? null,
      isAddedLoad: hit.isAddedLoad ?? false,
      delta: previousBest > 0 ? Math.round((value - previousBest) * 10) / 10 : null,
    })
  }

  // Les records en charge d'abord : des kg et des reps ne se comparent pas.
  const loadedRecords = records.filter((record) => record.weightKg != null)
  const relativeGain = (record: RecapRecord) =>
    (record.delta ?? 0) / (record.reps ?? record.durationSeconds ?? 1)
  const bestRecord =
    [...loadedRecords].sort(
      (a, b) =>
        (b.delta ?? 0) - (a.delta ?? 0) ||
        estimateOneRepMax(b.weightKg!, b.reps ?? 0) - estimateOneRepMax(a.weightKg!, a.reps ?? 0),
    )[0] ??
    [...records].sort((a, b) => relativeGain(b) - relativeGain(a))[0] ??
    null

  const timeline = buildSetTimeline(workout, { historicalMaxes, recordSetKeys })
  const durationSeconds = timeline.durationSeconds
  const durationMinutes = durationSeconds / 60

  const tonnageKg = workoutTonnage(workout)
  const setsCount = timeline.sets.length
  const repsCount = timeline.sets.reduce((sum, set) => sum + set.reps, 0)

  // Charge
  const loadRaw = computeLoadRaw(timeline)
  const historyRaw = history
    .filter((entry) => entry.id !== workout.id && toMs(entry.startedAt) < toMs(workout.startedAt))
    .slice(-60)
    .map((entry) => ({ entry, raw: loadRawFor(entry, history) }))
  const loadK = calibrateK(
    historyRaw.map((item) => item.raw),
    DEFAULT_LOAD_K,
  )
  const loadScore = scoreOn21(loadRaw, loadK)
  const fourWeeksAgo = toMs(workout.startedAt) - 28 * DAY_MS
  const recentLoads = historyRaw
    .filter((item) => toMs(item.entry.startedAt) >= fourWeeksAgo)
    .map((item) => scoreOn21(item.raw, loadK))
  const loadDelta =
    !input.adjusted && recentLoads.length > 0
      ? Math.round((loadScore - recentLoads.reduce((a, b) => a + b, 0) / recentLoads.length) * 10) / 10
      : null

  // FC
  const hasWear = hasWearData(input.heartRate)
  let heart: RecapModel['heart'] = null
  let effort: RecapModel['effort'] = null
  if (hasWear && input.heartRate) {
    const perMinute =
      input.heartRate.samples && input.heartRate.samples.length >= MIN_WEAR_SAMPLES
        ? heartRatePerMinute(input.heartRate.samples, durationSeconds)
        : (input.heartRate.perMinute ?? [])
    const zoneMinutes = zoneMinutesFromPerMinute(perMinute, maxHeartRate)
    heart = {
      avgBpm: input.heartRate.avgBpm,
      maxBpm: input.heartRate.maxBpm,
      perMinute,
      zoneMinutes,
      zoneBounds: zoneBounds(maxHeartRate),
      maxHeartRate,
      minutesZone3Plus: zoneMinutes[2] + zoneMinutes[3] + zoneMinutes[4],
    }
    const effortScore = scoreOn21(edwardsTrimp(zoneMinutes), DEFAULT_EFFORT_K)
    const effortAverage = averageEffortLastFourWeeks(
      input.heartRateHistory ?? [],
      workout,
      maxHeartRate,
    )
    effort = {
      score: effortScore,
      deltaVsAverage:
        !input.adjusted && effortAverage != null ? Math.round((effortScore - effortAverage) * 10) / 10 : null,
    }
  }
  const heartSummary =
    !hasWear && input.heartRate
      ? { avgBpm: input.heartRate.avgBpm, maxBpm: input.heartRate.maxBpm }
      : null

  // Tonnage historique (même modèle)
  const previous = input.adjusted ? [] : previousSameSessions(workout, history)
  const tonnageHistory = [...previous.slice(-5).map(workoutTonnage), tonnageKg]
  const last = previous.at(-1)
  const lastTonnage = last ? workoutTonnage(last) : 0
  const changePct = last ? percentChange(tonnageKg, lastTonnage) : null
  const tonnageChange =
    last && changePct != null ? { pct: changePct, previousDate: last.startedAt } : null

  // Densité
  const density =
    tonnageKg > 0
      ? { value: Math.round(tonnageKg / durationMinutes), unit: 'kg/min' as const }
      : { value: Math.round((setsCount / durationMinutes) * 10) / 10, unit: 'séries/min' as const }
  const densityBars = workout.exercises
    .map((exercise, exerciseIndex) => {
      const sets = timeline.sets.filter((set) => set.exerciseIndex === exerciseIndex)
      return {
        name: exercise.name,
        tonnage: sets.reduce((sum, set) => sum + set.tonnage, 0),
        intensity: sets.reduce((max, set) => Math.max(max, set.intensity), 0),
        count: sets.length,
      }
    })
    .filter((bar) => bar.count > 0)
    .slice(0, 5)
    .map(({ name, tonnage, intensity }) => ({ name, tonnage, intensity }))

  // Sous charge vs repos
  const tul = timeUnderLoadSeconds(timeline)
  const perExercise = workout.exercises
    .map((exercise, exerciseIndex) => {
      const sets = timeline.sets.filter((set) => set.exerciseIndex === exerciseIndex)
      return {
        name: exercise.name,
        sets: sets.length,
        timeUnderLoadSeconds: Math.round(sets.reduce((sum, set) => sum + (set.t1 - set.t0), 0)),
      }
    })
    .filter((row) => row.sets > 0)

  // Meilleure série (sans record) : en charge, sinon en reps, sinon en durée.
  const performances = workout.exercises.flatMap((exercise) =>
    exercise.sets.filter(isWorkSet).map((set) => {
      const weightKg = performanceIn('kg', set) || null
      const reps = set.reps || null
      return {
        key: exercise.key,
        name: exercise.name,
        weightKg,
        reps,
        durationSeconds: reps ? null : (set.durationSeconds ?? null),
        score: weightKg && reps ? estimateOneRepMax(weightKg, reps) : null,
      }
    }),
  )
  const highest = <T,>(items: T[], score: (item: T) => number): T | undefined =>
    items.reduce<T | undefined>(
      (best, item) => (best === undefined || score(item) > score(best) ? item : best),
      undefined,
    )
  const unloaded = performances.filter((item) => item.weightKg == null)
  const top =
    highest(performances.filter((item) => item.score != null), (item) => item.score!) ??
    highest(unloaded.filter((item) => item.reps != null), (item) => item.reps!) ??
    highest(unloaded, (item) => item.durationSeconds ?? 0)
  const bestSet: RecapModel['bestSet'] = top
    ? { name: top.name, weightKg: top.weightKg, reps: top.reps, durationSeconds: top.durationSeconds }
    : null

  const stepSource = bestRecord ?? top
  const stepKey = bestRecord?.exerciseKey ?? top?.key
  const recordSteps =
    stepSource && stepKey
      ? monthlyMaxSteps(stepKey, workout, history, performanceUnit(stepSource))
      : []

  const muscles = Object.entries(input.bodyIntensities)
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([key, value]) => ({
      key,
      label: MUSCLE_LABELS[key] ?? key,
      pct: Math.round(value * 100),
    }))

  return {
    title: workout.title,
    startedAt: workout.startedAt,
    endedAt: workout.endedAt,
    isEmom: workout.sessionMode === 'emom',
    hasWear,
    durationSeconds,
    tonnageKg,
    setsCount,
    repsCount,
    kcal: Math.round(input.kcal),
    heart,
    heartSummary,
    load: { score: loadScore, deltaVsAverage: loadDelta },
    effort,
    tonnageHistory,
    tonnageChange,
    density,
    densityBars,
    timeline,
    tonnageMinutes: cumulativeTonnageByMinute(timeline),
    workRest: {
      cells: workRestCells(timeline),
      timeUnderLoadSeconds: tul,
      restSeconds: Math.max(0, durationSeconds - tul),
      averageRestSeconds: averageRestSeconds(timeline),
      perExercise,
    },
    records,
    bestRecord,
    bestSet,
    recordSteps,
    progressions: input.adjusted ? [] : exerciseProgressions(workout, history),
    muscles,
  }
}

// ---------------------------------------------------------------------------
// Formatage
// ---------------------------------------------------------------------------

const frNumber = (digits: number) =>
  new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

/** 14.2 → « 14,2 » */
export function formatScore(value: number) {
  return frNumber(1).format(value)
}

/** 8420 → « 8 420 » (espace fine insécable remplacée par une espace simple). */
export function formatKg(value: number) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
    .format(Math.round(value))
    .replace(/[\u202f\u00a0]/g, ' ')
}

const formatLoad = (kg: number) => kg.toLocaleString('fr-FR', { maximumFractionDigits: 2 })

/** Valeur et unité d'une performance : « 100 » ou « +12,5 » + « kg », « 15 » + « reps », « 1:10 » + « ». */
export function formatPerformance(
  performance: Omit<RecapPerformance, 'name'>,
): { value: string; unit: string } {
  if (performance.weightKg != null) {
    const sign = performance.isAddedLoad ? '+' : ''
    return { value: `${sign}${formatLoad(performance.weightKg)}`, unit: 'kg' }
  }
  if (performance.reps != null) {
    return { value: String(performance.reps), unit: performance.reps > 1 ? 'reps' : 'rep' }
  }
  const [value = '', unit = ''] = formatDurationClock(performance.durationSeconds ?? 0).split(' ')
  return { value, unit }
}

/** « +5 kg », « +2 reps », « +15 s » ; null sans progrès mesurable. */
export function formatRecordDelta(record: RecapRecord): string | null {
  if (record.delta == null || record.delta <= 0) return null
  switch (performanceUnit(record)) {
    case 'kg':
      return `+${formatLoad(record.delta)} kg`
    case 'reps':
      return `+${record.delta} ${record.delta > 1 ? 'reps' : 'rep'}`
    case 'seconds':
      return `+${formatDurationClock(record.delta)}`
  }
}

/** 8420 → « 8,4 t » ; < 1000 → « 850 kg » */
export function formatTonnes(value: number) {
  if (value < 1000) {
    return `${formatKg(value)} kg`
  }
  return `${frNumber(1).format(value / 1000)} t`
}

/** 3492 s → « 58′ » */
export function formatMinutesPrime(seconds: number) {
  return `${Math.round(seconds / 60)}′`
}

/** 215 s → « 3′35 » */
export function formatMinSec(seconds: number) {
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}′${String(rest).padStart(2, '0')}`
}

/** 3492 s → « 58:12 » */
export function formatClock(seconds: number) {
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  const mmss = `${String(minutes).padStart(hours > 0 ? 2 : 1, '0')}:${String(rest).padStart(2, '0')}`
  return hours > 0 ? `${hours}:${mmss}` : mmss
}

export function formatSignedPct(pct: number) {
  if (pct === 0) {
    return '= 0 %'
  }
  return `${pct > 0 ? '+' : '−'}${Math.abs(pct)} %`
}

export function formatSignedScore(delta: number) {
  return `${delta >= 0 ? '+' : '−'}${frNumber(1).format(Math.abs(delta))}`
}
