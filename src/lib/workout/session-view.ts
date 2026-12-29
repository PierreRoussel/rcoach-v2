import type { ActiveSet } from '@/lib/workout/active-store'
import type { ExerciseKind } from '@/lib/workout/progressive-overload'

export type SessionView = 'full' | 'simple'

const KEY = 'workout-view'

const keyOf = (userId: string | undefined) => (userId ? `${KEY}:${userId}` : KEY)

export function readSessionView(userId?: string): SessionView {
  try {
    return localStorage.getItem(keyOf(userId)) === 'simple' ? 'simple' : 'full'
  } catch {
    return 'full'
  }
}

export function saveSessionView(view: SessionView, userId?: string) {
  try {
    localStorage.setItem(keyOf(userId), view)
  } catch {
    // Stockage indisponible : le choix vaut pour cet écran seulement.
  }
}

export type SetMetric = { field: 'weightKg' | 'reps' | 'durationSeconds'; value: string; unit: string }

const fr = (value: number) => String(value).replace('.', ',')

/** Chiffres affichés en grand : ce qui est affiché est ce qui sera enregistré. */
export function setMetrics(set: ActiveSet, kind: ExerciseKind): SetMetric[] {
  const weight: SetMetric = {
    field: 'weightKg',
    value: set.weightKg != null ? fr(set.weightKg) : '?',
    unit: 'kg',
  }
  const reps: SetMetric = {
    field: 'reps',
    value: set.isAmrap ? 'Max' : set.reps != null ? String(set.reps) : '?',
    unit: 'reps',
  }
  const duration: SetMetric = {
    field: 'durationSeconds',
    value: set.durationSeconds != null ? String(set.durationSeconds) : '?',
    unit: 's',
  }
  if (kind === 'timed' || kind === 'cardio') return [duration]
  if (kind === 'loaded_timed') return [weight, duration]
  if (kind === 'band') return [reps]
  if (kind === 'bodyweight') return set.weightKg ? [{ ...weight, unit: 'kg de lest' }, reps] : [reps]
  return [weight, reps]
}

/** Premier chiffre que la séance ne prévoit pas : demandé une fois, au moment de valider. */
export function missingField(set: ActiveSet, kind: ExerciseKind): SetMetric['field'] | null {
  if (set.isAmrap) return 'reps'
  return setMetrics(set, kind).find((metric) => metric.value === '?')?.field ?? null
}

/** L'effort se note à la dernière série de l'exercice, s'il ne l'est pas déjà (autre vue, montre). */
export function needsEffort(sets: readonly ActiveSet[], set: ActiveSet): boolean {
  return set.setIndex === sets.length - 1 && set.rpe == null
}

/** « 10x40kg » (colonne Préc.) devient « 40 kg × 10 ». Tout autre format passe tel quel. */
export function readableSet(summary: string): string {
  const match = /^(\d+)x([\d.,]+)kg$/.exec(summary)
  return match ? `${match[2]!.replace('.', ',')} kg × ${match[1]}` : summary
}
