import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'

export type MuscleSummaryInput = {
  muscle_group?: string | null
  exercise?: { muscle_group?: string | null } | null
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

  for (const line of lines) {
    const group = readMuscleGroup(line)
    const normalized = normalizeMuscleGroup(group)
    labels.add(MUSCLE_GROUP_LABELS[normalized])
  }

  if (labels.size === 0) {
    return 'Corps entier'
  }

  return [...labels].sort((a, b) => a.localeCompare(b, 'fr')).join(', ')
}