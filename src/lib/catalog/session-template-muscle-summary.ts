import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import { isWarmUpExerciseName } from '@/lib/workout/progressive-overload'

export type MuscleSummaryInput = {
  muscle_group?: string | null
  exercise?: { muscle_group?: string | null; name?: string | null } | null
}

/** Lignes de travail : la ligne « Échauffement » ne compte pas dans les muscles sollicités. */
export function withoutWarmUpLines<T extends MuscleSummaryInput>(lines: T[]): T[] {
  const working = lines.filter((line) => !isWarmUpExerciseName(line.exercise?.name ?? ''))
  return working.length > 0 ? working : lines
}

function readMuscleGroup(entry: MuscleSummaryInput): string | null {
  if (entry.muscle_group) {
    return entry.muscle_group
  }

  return entry.exercise?.muscle_group ?? null
}

/** Résume les groupes musculaires distincts d'un modèle (libellés FR, triés). */
export function summarizeTemplateMuscleGroups(lines: MuscleSummaryInput[]): string {
  const labels = new Set<string>()

  for (const line of withoutWarmUpLines(lines)) {
    const group = readMuscleGroup(line)
    const normalized = normalizeMuscleGroup(group)
    labels.add(MUSCLE_GROUP_LABELS[normalized])
  }

  if (labels.size === 0) {
    return 'Corps entier'
  }

  return [...labels].sort((a, b) => a.localeCompare(b, 'fr')).join(', ')
}