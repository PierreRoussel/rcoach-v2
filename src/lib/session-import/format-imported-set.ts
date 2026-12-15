import type { ImportedSet } from '@/lib/session-import/schema'

/** Résumé lisible d'une série importée (écran de revue). */
export function formatImportedSet(set: ImportedSet): string {
  const parts: string[] = []
  if (set.set_type === 'warmup') parts.push('Éch.')
  if (set.is_amrap) parts.push(set.reps != null ? `${set.reps}+ (AMRAP)` : 'AMRAP')
  else if (set.reps != null) parts.push(set.reps_max ? `${set.reps}-${set.reps_max} reps` : `${set.reps} reps`)
  if (set.duration_seconds != null) parts.push(`${set.duration_seconds} s`)
  if (set.distance_m != null) parts.push(`${set.distance_m} m`)
  if (set.weight_kg != null) parts.push(`${set.weight_kg} kg${set.weight_unit_source === 'lb' ? ' (lb)' : ''}`)
  if (set.target_percent_1rm != null) parts.push(`${set.target_percent_1rm} % 1RM`)
  if (set.target_rpe != null) parts.push(`RPE ${set.target_rpe}`)
  if (set.tempo) parts.push(`tempo ${set.tempo}`)
  if (set.rest_seconds != null) parts.push(`repos ${set.rest_seconds} s`)
  return parts.join(' · ') || '—'
}
