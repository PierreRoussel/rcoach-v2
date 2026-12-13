import { slugifyFr } from '@/lib/seo/slugify-fr'
import { muscleGroupSlug } from '@/lib/seo/muscle-group-slugs'
import type { MuscleGroup } from '@/lib/workout/exercise-meta'
import {
  resolveExerciseDisplayName,
  type ExerciseNameSource,
} from '@/lib/workout/translate-exercise-name'

export type ExerciseSlugSource = ExerciseNameSource & {
  id: string
  muscle_group: MuscleGroup | string
}

export function exerciseDisplayNameFr(exercise: ExerciseNameSource): string {
  return resolveExerciseDisplayName(exercise, 'fr')
}

export function exerciseSlugFr(exercise: ExerciseNameSource): string {
  const label = exerciseDisplayNameFr(exercise)
  const base = slugifyFr(label || exercise.name)
  return base || 'exercice'
}

export function exerciseCatalogPath(
  exercise: Pick<ExerciseSlugSource, 'name' | 'name_fr' | 'muscle_group'>,
  slugOverride?: string,
): string {
  const group =
    typeof exercise.muscle_group === 'string'
      ? (exercise.muscle_group as MuscleGroup)
      : exercise.muscle_group
  const groupSegment = muscleGroupSlug(group)
  const slugSegment = slugOverride ?? exerciseSlugFr(exercise)
  return `/exercices/${groupSegment}/${slugSegment}`
}

export function shortExerciseIdSuffix(id: string): string {
  return id.replace(/-/g, '').slice(0, 8)
}

/**
 * Garantit des slugs uniques dans une liste (suffixe id court si collision).
 */
export function assignUniqueExerciseSlugs<T extends ExerciseSlugSource>(
  exercises: T[],
): Array<T & { catalogSlug: string }> {
  const used = new Map<string, number>()

  return exercises.map((exercise) => {
    const base = exerciseSlugFr(exercise)
    const count = used.get(base) ?? 0
    used.set(base, count + 1)

    const catalogSlug =
      count === 0 ? base : `${base}-${shortExerciseIdSuffix(exercise.id)}`

    return { ...exercise, catalogSlug }
  })
}

export function findExerciseByCatalogSlug<
  T extends ExerciseSlugSource & { catalogSlug?: string },
>(exercises: T[], slug: string): T | undefined {
  const withSlugs = exercises.every((item) => item.catalogSlug != null)
    ? exercises
    : assignUniqueExerciseSlugs(exercises)

  return withSlugs.find((item) => item.catalogSlug === slug)
}