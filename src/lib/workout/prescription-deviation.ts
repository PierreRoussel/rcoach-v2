import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'

export const DEVIATION_REASONS = [
  { value: 'douleur', label: 'Douleur' },
  { value: 'materiel', label: 'Matériel indisponible' },
  { value: 'trop_facile', label: 'Trop facile' },
  { value: 'trop_dur', label: 'Trop dur' },
  { value: 'autre', label: 'Autre' },
] as const

export type DeviationReason = (typeof DEVIATION_REASONS)[number]['value']

export function deviationReasonLabel(reason: string | null | undefined): string | null {
  return DEVIATION_REASONS.find((r) => r.value === reason)?.label ?? null
}

type PrescribedSet = ProgramTemplateSnapshot['exercises'][number]['sets'][number]

/** « 3 × 80 kg × 8 », « 2 × 45 s · 1 × 60 kg × 5 » (échauffements exclus). */
export function summarizePrescribedSets(sets: PrescribedSet[]): string {
  const parts: Array<{ label: string; count: number }> = []
  for (const set of sets) {
    if (set.setType === 'warmup') continue
    let label: string
    if (set.durationSeconds != null && set.reps == null) label = `${set.durationSeconds} s`
    else if (set.weightKg != null && set.reps != null) label = `${set.weightKg} kg × ${set.reps}`
    else if (set.reps != null) label = `${set.reps} reps`
    else if (set.weightKg != null) label = `${set.weightKg} kg`
    else label = 'série libre'
    const last = parts[parts.length - 1]
    if (last && last.label === label) last.count += 1
    else parts.push({ label, count: 1 })
  }
  return parts.map((p) => `${p.count} × ${p.label}`).join(' · ')
}

type DoneLine = {
  exerciseId: string
  prescribedExerciseId?: string | null
}

/**
 * Exercices prévus par le coach absents de la séance réalisée (ni faits, ni remplacés).
 * Appariement multiset : un exercice prévu deux fois doit apparaître deux fois.
 */
export function findSkippedPrescribedExercises(
  prescribed: Array<{ exerciseId: string }>,
  doneLines: DoneLine[],
): string[] {
  const available = doneLines.map((line) => line.prescribedExerciseId ?? line.exerciseId)
  const skipped: string[] = []
  for (const line of prescribed) {
    const index = available.indexOf(line.exerciseId)
    if (index >= 0) available.splice(index, 1)
    else skipped.push(line.exerciseId)
  }
  return skipped
}

type LoadSet = { setIndex: number; setType?: string; weightKg: number | null }
type LoadLine<S extends LoadSet> = { exerciseId: string; sets: S[] }

/**
 * Progression autonome : préremplit avec les dernières charges réelles de l'athlète
 * quand elles dépassent la prescription. La cible coach reste dans le snapshot.
 */
export function prefillWithLastLoads<S extends LoadSet, L extends LoadLine<S>>(
  lines: L[],
  lastDone: Array<{ exerciseId: string; sets: Array<{ setIndex: number; weightKg: number | null }> }>,
): L[] {
  const byExercise = new Map<string, Array<{ setIndex: number; weightKg: number | null }>>()
  for (const line of lastDone) {
    if (!byExercise.has(line.exerciseId)) byExercise.set(line.exerciseId, line.sets)
  }
  return lines.map((line) => {
    const previous = byExercise.get(line.exerciseId)
    if (!previous?.length) return line
    let workIndex = 0
    return {
      ...line,
      sets: line.sets.map((set) => {
        if (set.setType === 'warmup') return set
        const prev = previous[Math.min(workIndex, previous.length - 1)]
        workIndex += 1
        const prevWeight = prev?.weightKg
        if (prevWeight == null) return set
        if (set.weightKg == null || prevWeight > set.weightKg) {
          return { ...set, weightKg: prevWeight }
        }
        return set
      }),
    }
  })
}
