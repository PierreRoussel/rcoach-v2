import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { deviationReasonLabel } from '@/lib/workout/prescription-deviation'

/** Écart de charge totale au-delà duquel une séance est « adaptée ». */
export const LOAD_DEVIATION_THRESHOLD = 0.1
/** Fenêtre du signal « Douleur signalée » sur la fiche client. */
export const PAIN_SIGNAL_DAYS = 14

export type DoneWorkoutLine = {
  exercise_id: string
  prescribed_exercise_id?: string | null
  deviation_reason?: string | null
  skipped?: boolean | null
  exercise?: { name: string } | null
  sets: Array<{ weight_kg: number | null; reps: number | null; set_type?: string | null }>
}

export type DiffBadge = { label: string; tone: 'neutral' | 'warn' | 'pain' }

export type DiffRow = {
  prescribedName: string | null
  prescribedLabel: string | null
  doneName: string | null
  doneLabel: string | null
  badges: DiffBadge[]
}

export type PrescriptionDiff = {
  status: 'conforme' | 'adaptee'
  hasPain: boolean
  rows: DiffRow[]
}

type PrescribedLine = ProgramTemplateSnapshot['exercises'][number]

function workSets<T extends { setType?: string | null; set_type?: string | null }>(sets: T[]): T[] {
  return sets.filter((set) => (set.setType ?? set.set_type) !== 'warmup')
}

function prescribedTonnage(line: PrescribedLine): number {
  return workSets(line.sets).reduce((sum, s) => sum + (s.weightKg ?? 0) * (s.reps ?? 0), 0)
}

function doneTonnage(line: DoneWorkoutLine): number {
  return workSets(line.sets).reduce((sum, s) => sum + (s.weight_kg ?? 0) * (s.reps ?? 0), 0)
}

function maxWeight(values: Array<number | null>): number | null {
  const weights = values.filter((v): v is number => v != null)
  return weights.length ? Math.max(...weights) : null
}

function setsLabel(count: number, weight: number | null, reps: number | null): string {
  if (count === 0) return '0 série'
  const load = weight != null && reps != null ? `${weight} kg × ${reps}` : reps != null ? `${reps} reps` : weight != null ? `${weight} kg` : 'séries'
  return `${count} × ${load}`
}

function prescribedLabel(line: PrescribedLine): string {
  const sets = workSets(line.sets)
  return setsLabel(sets.length, maxWeight(sets.map((s) => s.weightKg)), sets[0]?.reps ?? null)
}

function doneLabel(line: DoneWorkoutLine): string {
  const sets = workSets(line.sets)
  return setsLabel(sets.length, maxWeight(sets.map((s) => s.weight_kg)), sets[0]?.reps ?? null)
}

function signed(value: number, unit: string): string {
  const rounded = Math.round(value * 10) / 10
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} ${unit}`
}

/**
 * Prévu (snapshot coach) vs fait (workout lié). Calculé, jamais stocké.
 * « Adaptée » : un remplacement, un exercice sauté, ou une charge totale à ±10 % du prévu.
 */
export function diffPrescribedVsDone(
  snapshot: Pick<ProgramTemplateSnapshot, 'exercises'>,
  doneLines: DoneWorkoutLine[],
): PrescriptionDiff {
  const remaining = [...doneLines]
  const rows: DiffRow[] = []
  let adapted = false
  let hasPain = false
  let prescribedTotal = 0
  let doneTotal = 0

  for (const prescribed of snapshot.exercises) {
    const index = remaining.findIndex(
      (line) => (line.prescribed_exercise_id ?? line.exercise_id) === prescribed.exerciseId,
    )
    prescribedTotal += prescribedTonnage(prescribed)
    if (index < 0) {
      adapted = true
      rows.push({
        prescribedName: prescribed.exerciseName,
        prescribedLabel: prescribedLabel(prescribed),
        doneName: null,
        doneLabel: null,
        badges: [{ label: 'Sauté', tone: 'warn' }],
      })
      continue
    }
    const [done] = remaining.splice(index, 1)
    doneTotal += doneTonnage(done)
    const badges: DiffBadge[] = []
    const reason = deviationReasonLabel(done.deviation_reason)
    if (done.skipped || workSets(done.sets).length === 0) {
      adapted = true
      badges.push({ label: reason ? `Sauté (${reason.toLowerCase()})` : 'Sauté', tone: done.deviation_reason === 'douleur' ? 'pain' : 'warn' })
    } else if (done.prescribed_exercise_id && done.prescribed_exercise_id !== done.exercise_id) {
      adapted = true
      badges.push({
        label: reason ? `Remplacé (${reason.toLowerCase()})` : 'Remplacé',
        tone: done.deviation_reason === 'douleur' ? 'pain' : 'warn',
      })
    } else {
      const pw = maxWeight(workSets(prescribed.sets).map((s) => s.weightKg))
      const dw = maxWeight(workSets(done.sets).map((s) => s.weight_kg))
      if (pw != null && dw != null && dw !== pw) badges.push({ label: signed(dw - pw, 'kg'), tone: 'neutral' })
      const pr = workSets(prescribed.sets)[0]?.reps
      const dr = workSets(done.sets)[0]?.reps
      if (pr != null && dr != null && dr !== pr) badges.push({ label: signed(dr - pr, 'reps'), tone: 'neutral' })
    }
    if (done.deviation_reason === 'douleur') hasPain = true
    rows.push({
      prescribedName: prescribed.exerciseName,
      prescribedLabel: prescribedLabel(prescribed),
      doneName: done.skipped ? null : done.exercise?.name ?? null,
      doneLabel: done.skipped ? null : doneLabel(done),
      badges,
    })
  }

  for (const extra of remaining) {
    if (extra.skipped) continue
    doneTotal += doneTonnage(extra)
    rows.push({
      prescribedName: null,
      prescribedLabel: null,
      doneName: extra.exercise?.name ?? null,
      doneLabel: doneLabel(extra),
      badges: [{ label: 'Ajouté', tone: 'neutral' }],
    })
  }

  if (prescribedTotal > 0 && Math.abs(doneTotal - prescribedTotal) / prescribedTotal > LOAD_DEVIATION_THRESHOLD) {
    adapted = true
  }

  return { status: adapted ? 'adaptee' : 'conforme', hasPain, rows }
}

/** Douleur signalée dans les N derniers jours → workout le plus récent concerné. */
export function latestPainWorkout<W extends { started_at: string; workout_exercises: Array<{ deviation_reason?: string | null }> }>(
  workouts: W[],
  now: Date,
  days = PAIN_SIGNAL_DAYS,
): W | null {
  const since = now.getTime() - days * 86_400_000
  return (
    [...workouts]
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .find(
        (w) =>
          new Date(w.started_at).getTime() >= since &&
          w.workout_exercises.some((line) => line.deviation_reason === 'douleur'),
      ) ?? null
  )
}
