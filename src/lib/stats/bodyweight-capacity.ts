/**
 * Estimation du max de reps en une série, au poids du corps (SPEC-ATH-024).
 * Jamais de chiffre estimé sans effort connu : la série donne alors un plancher (« au moins »).
 */
import {
  isBodyweightRepsLine,
  liftsFullBodyweight,
  setKindOf,
} from '@/lib/stats/exercise-metric'
import type { ExerciseSession } from '@/lib/stats/exercise-progression'
import { nearestWeighIn, type WeighIn } from '@/lib/strength/strength-level'

export type RepEvidenceSet = {
  id: string
  date: string // ISO
  reps: number
  /** Lest en kg ; 0 sans lest. */
  addedKg: number
  setType: string
  rpe: number | null
  /** Pesée la plus proche, à 90 jours au plus ; null sinon. */
  bodyweightKg: number | null
}

export type RepCapacity =
  | { status: 'none' }
  | { status: 'at_least'; reps: number; source: RepEvidenceSet }
  | { status: 'tested'; reps: number; source: RepEvidenceSet }
  | { status: 'estimated'; reps: number; low: number; high: number; fromAddedLoad: boolean; source: RepEvidenceSet }

export const CAPACITY_WINDOW_DAYS = 42
const MAX_RIR = 3
const MAX_REPS_WITH_ADDED_LOAD = 12
const MAX_ADDED_LOAD_RATIO = 0.6
const MAX_CONVERTED_REPS = 30
/** Une pesée plus éloignée de la série n'est pas utilisée pour convertir un lest. */
const MAX_WEIGH_IN_GAP_DAYS = 90
/** Au-delà, on ne demande plus l'effort d'une série : le souvenir n'est plus fiable. */
const MAX_QUESTION_AGE_DAYS = 7
const DAY_MS = 86_400_000

/** Reps en réserve ; null si la série ne dit rien de la proximité de l'échec. */
export function repsInReserve(set: Pick<RepEvidenceSet, 'setType' | 'rpe'>): number | null {
  if (set.setType === 'failure') return 0
  if (set.rpe == null) return null
  const rir = 10 - set.rpe
  return rir >= 0 && rir <= MAX_RIR ? rir : null
}

type Candidate = Exclude<RepCapacity, { status: 'none' | 'at_least' }>

function direct(set: RepEvidenceSet): Candidate | null {
  const rir = repsInReserve(set)
  if (rir == null || set.addedKg > 0) return null
  if (rir === 0) return { status: 'tested', reps: set.reps, source: set }
  const reps = Math.floor(set.reps + rir)
  return {
    status: 'estimated',
    reps,
    low: Math.max(set.reps, reps - 1),
    high: reps + Math.max(2, Math.ceil(reps * 0.15)),
    fromAddedLoad: false,
    source: set,
  }
}

/** Epley sur la masse totale (corps + lest), ramené au poids du corps seul. */
function fromAddedLoad(set: RepEvidenceSet): Candidate | null {
  const rir = repsInReserve(set)
  const { bodyweightKg: body, addedKg } = set
  if (rir == null || !body || addedKg <= 0) return null
  if (set.reps > MAX_REPS_WITH_ADDED_LOAD || addedKg > body * MAX_ADDED_LOAD_RATIO) return null
  const toFailure = set.reps + rir
  // Une répétition maximale vaut la charge elle-même, comme dans estimateOneRepMax.
  const oneRmTotal = (body + addedKg) * (toFailure <= 1 ? 1 : 1 + toFailure / 30)
  const reps = Math.floor(30 * (oneRmTotal / body - 1) + 1e-9)
  if (reps < set.reps || reps > MAX_CONVERTED_REPS) return null
  const margin = Math.max(2, Math.ceil(reps * 0.2))
  return {
    status: 'estimated',
    reps,
    low: Math.max(set.reps, reps - margin),
    high: reps + margin,
    fromAddedLoad: true,
    source: set,
  }
}

function better(a: Candidate, b: Candidate | null): boolean {
  if (!b || a.reps !== b.reps) return !b || a.reps > b.reps
  if (a.status !== b.status) return a.status === 'tested'
  return new Date(a.source.date) > new Date(b.source.date)
}

/** `convertAddedLoad` : seulement tractions et dips (liste de la spec). */
export function estimateRepCapacity(
  sets: readonly RepEvidenceSet[],
  now: Date,
  options: { convertAddedLoad: boolean },
): RepCapacity {
  const since = now.getTime() - CAPACITY_WINDOW_DAYS * DAY_MS
  const usable = sets.filter((set) => {
    const time = new Date(set.date).getTime()
    return set.setType !== 'warmup' && set.reps > 0 && time >= since && time <= now.getTime()
  })
  let floor: RepEvidenceSet | null = null
  let best: Candidate | null = null
  let converted: Candidate | null = null
  for (const set of usable) {
    if (!floor || set.reps > floor.reps || (set.reps === floor.reps && set.date > floor.date)) floor = set
    const a = direct(set)
    if (a && better(a, best)) best = a
    const b = options.convertAddedLoad ? fromAddedLoad(set) : null
    if (b && better(b, converted)) converted = b
  }
  // Une série au poids du corps proche de l'échec passe toujours avant une conversion.
  const chosen = best ?? converted
  if (chosen && floor && chosen.reps >= floor.reps) return chosen
  return floor ? { status: 'at_least', reps: floor.reps, source: floor } : { status: 'none' }
}

/** Séries en reps d'une ou plusieurs séances, dans l'ordre où elles ont été faites. */
export function collectRepEvidence(
  sessions: readonly ExerciseSession[],
  weighIns: readonly WeighIn[],
): RepEvidenceSet[] {
  return sessions.flatMap((session) => {
    const weighIn = nearestWeighIn(weighIns, session.date)
    const bodyweightKg =
      weighIn && weighIn.gapDays <= MAX_WEIGH_IN_GAP_DAYS ? weighIn.bodyweightKg : null
    return session.sets
      .filter((set) => ['load', 'reps'].includes(setKindOf(set) ?? ''))
      .map((set) => ({
        id: set.id ?? '',
        date: session.date,
        reps: set.reps!,
        addedKg: set.weight_kg ?? 0,
        setType: set.set_type,
        rpe: set.rpe,
        bodyweightKg,
      }))
  })
}

/** Max de reps d'un exercice ; null si l'exercice ne se compte pas en reps au poids du corps. */
export function exerciseRepCapacity(
  sessions: readonly ExerciseSession[],
  weighIns: readonly WeighIn[],
  now: Date,
): RepCapacity | null {
  const line = sessions.at(-1)?.line
  if (!line || !isBodyweightRepsLine(line)) return null
  return estimateRepCapacity(collectRepEvidence(sessions, weighIns), now, {
    convertAddedLoad: liftsFullBodyweight(line.exercise),
  })
}

/** Série dont l'effort manque et dont la réponse donnerait une estimation. */
export function effortQuestionSet(
  capacity: RepCapacity,
  now: Date,
  convertAddedLoad: boolean,
): RepEvidenceSet | null {
  if (capacity.status !== 'at_least') return null
  const { source } = capacity
  if (!source.id || source.rpe != null || source.setType === 'failure') return null
  if (now.getTime() - new Date(source.date).getTime() > MAX_QUESTION_AGE_DAYS * DAY_MS) return null
  const answerHelps = source.addedKg <= 0 || (convertAddedLoad && source.bodyweightKg != null)
  return answerHelps ? source : null
}
