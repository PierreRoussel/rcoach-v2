import type { ExerciseKind } from '@/lib/workout/progressive-overload'

export function getSetPerformanceColumnLabels(kind: ExerciseKind): string[] {
  switch (kind) {
    case 'bodyweight':
    case 'band':
      return ['reps']
    case 'timed':
    case 'cardio':
      return ['durée (s)']
    case 'loaded_timed':
      return ['kg', 'durée (s)']
    default:
      return ['kg', 'reps']
  }
}
