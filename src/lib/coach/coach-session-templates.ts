import type { WorkoutTemplate } from '@/lib/graphql/operations'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'

/**
 * Modèles coach + séances perso déjà posées dans le programme (sans doublon),
 * dans l'ordre : modèles coach d'abord.
 */
export function mergeCoachLibraryTemplates(
  coachTemplates: WorkoutTemplate[],
  personalTemplates: WorkoutTemplate[],
  assignedTemplateIds: Iterable<string>,
): WorkoutTemplate[] {
  const assigned = new Set(assignedTemplateIds)
  const seen = new Set(coachTemplates.map((template) => template.id))
  const extras = personalTemplates.filter(
    (template) => assigned.has(template.id) && !seen.has(template.id),
  )
  return [...coachTemplates, ...extras]
}

/** Recherche insensible à la casse et aux accents sur le nom et les exercices. */
export function filterCoachTemplatesByQuery(
  templates: WorkoutTemplate[],
  query: string,
): WorkoutTemplate[] {
  const needle = normalizeSearch(query)
  if (!needle) {
    return templates
  }
  return templates.filter((template) => {
    const haystack = [
      template.name,
      template.folder_name ?? '',
      ...template.workout_template_exercises.map(
        (entry) => entry.exercise?.name_fr ?? entry.exercise?.name ?? '',
      ),
    ]
      .map(normalizeSearch)
      .join(' ')
    return haystack.includes(needle)
  })
}

function normalizeSearch(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/** Groupes musculaires principaux d'un modèle (par nombre d'exercices), libellés FR. */
export function templateMuscleSummary(template: WorkoutTemplate, limit = 3): string[] {
  const counts = new Map<string, number>()
  for (const entry of template.workout_template_exercises) {
    const group = entry.exercise?.muscle_group
    if (!group) {
      continue
    }
    const label = MUSCLE_GROUP_LABELS[normalizeMuscleGroup(group)]
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
    .slice(0, limit)
    .map(([label]) => label)
}

/** Nombre de séries de travail prévues (hors échauffement). */
export function templateWorkingSetCount(template: WorkoutTemplate): number {
  return template.workout_template_exercises.reduce(
    (total, entry) =>
      total +
      (entry.workout_template_sets ?? []).filter((set) => set.set_type !== 'warmup').length,
    0,
  )
}

/** Nombre de programmes (distincts) qui utilisent chaque modèle. */
export function countTemplateProgramUsage(
  programs: Array<{
    id: string
    program_sessions?: Array<{ workout_template_id?: string | null }> | null
  }>,
): Map<string, number> {
  const usage = new Map<string, number>()
  for (const program of programs) {
    const ids = new Set(
      (program.program_sessions ?? [])
        .map((session) => session.workout_template_id)
        .filter((id): id is string => Boolean(id)),
    )
    for (const id of ids) {
      usage.set(id, (usage.get(id) ?? 0) + 1)
    }
  }
  return usage
}
