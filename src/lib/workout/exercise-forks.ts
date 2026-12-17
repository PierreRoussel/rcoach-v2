import type { Exercise } from '@/lib/graphql/operations'
import { MUSCLE_GROUP_LABELS } from '@/lib/stats/muscle-groups'
import { EQUIPMENT_LABELS } from '@/lib/workout/exercise-labels'

/**
 * Copies locales d'exercices (« forks ») : un utilisateur qui modifie un exercice
 * public obtient une copie personnelle liée à l'original. L'admin peut ensuite
 * valider la copie, qui devient alors la version par défaut pour tout le monde.
 */

export type ExerciseForkStatus = 'pending' | 'approved' | 'rejected'

/** Champs qu'un utilisateur peut modifier sur sa copie (et que l'admin fusionne). */
export const EXERCISE_FORK_FIELDS = [
  'name_fr',
  'name',
  'muscle_group',
  'secondary_muscle_groups',
  'equipment',
  'tracking_mode',
  'description_fr',
  'demo_poster_file_id',
] as const

export type ExerciseForkField = (typeof EXERCISE_FORK_FIELDS)[number]

export type ExerciseForkValues = {
  name: string
  name_fr: string | null
  muscle_group: string | null
  secondary_muscle_groups: string[]
  equipment: string | null
  tracking_mode: string | null
  /** Description affichée dans la fiche exercice. */
  description_fr: string | null
  /** Illustration (image) de l'exercice, fichier Nhost Storage. */
  demo_poster_file_id: string | null
}

/** Entrée tolérante (lignes GraphQL où les champs peuvent être absents ou nuls). */
export type ExerciseForkInput = {
  name: string
  name_fr?: string | null
  muscle_group?: string | null
  secondary_muscle_groups?: readonly string[] | null
  equipment?: string | null
  tracking_mode?: string | null
  description_fr?: string | null
  demo_poster_file_id?: string | null
}

export const EXERCISE_FORK_FIELD_LABELS: Record<ExerciseForkField, string> = {
  name_fr: 'Nom (FR)',
  name: 'Nom (EN)',
  muscle_group: 'Muscle principal',
  secondary_muscle_groups: 'Muscles secondaires',
  equipment: 'Équipement',
  tracking_mode: 'Suivi',
  description_fr: 'Description',
  demo_poster_file_id: 'Illustration',
}

type ForkAwareExercise = Pick<Exercise, 'id' | 'is_public'> & {
  created_by?: string | null
  forked_from_id?: string | null
  fork_status?: string | null
}

export function isActiveFork(exercise: ForkAwareExercise): boolean {
  return Boolean(exercise.forked_from_id) && exercise.fork_status !== 'approved'
}

/** Copie active de l'utilisateur pour un exercice de base, s'il en a une. */
export function findUserFork<T extends ForkAwareExercise>(
  exercises: readonly T[],
  baseId: string,
  userId: string | null | undefined,
): T | null {
  if (!userId) return null
  return (
    exercises.find(
      (exercise) =>
        exercise.forked_from_id === baseId &&
        exercise.created_by === userId &&
        isActiveFork(exercise),
    ) ?? null
  )
}

/**
 * Catalogue vu par l'utilisateur : ses copies actives remplacent l'exercice de base
 * et les copies déjà fusionnées disparaissent (l'original porte la modification).
 */
export function resolveUserExerciseCatalog<T extends ForkAwareExercise>(
  exercises: readonly T[],
  userId: string | null | undefined,
): T[] {
  const replacedBaseIds = new Set<string>()
  for (const exercise of exercises) {
    if (
      userId &&
      exercise.created_by === userId &&
      exercise.forked_from_id &&
      isActiveFork(exercise)
    ) {
      replacedBaseIds.add(exercise.forked_from_id)
    }
  }

  return exercises.filter((exercise) => {
    if (exercise.forked_from_id && exercise.fork_status === 'approved') return false
    if (exercise.forked_from_id && exercise.created_by !== userId) return false
    return !replacedBaseIds.has(exercise.id)
  })
}

export function toForkValues(exercise: ExerciseForkInput): ExerciseForkValues {
  return {
    name: exercise.name,
    name_fr: normalizeText(exercise.name_fr),
    muscle_group: exercise.muscle_group ?? null,
    secondary_muscle_groups: [...(exercise.secondary_muscle_groups ?? [])].sort(),
    equipment: exercise.equipment ?? null,
    tracking_mode: exercise.tracking_mode ?? 'auto',
    description_fr: normalizeText(exercise.description_fr),
    demo_poster_file_id: exercise.demo_poster_file_id ?? null,
  }
}

function normalizeText(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

export type ExerciseForkDiffEntry = {
  field: ExerciseForkField
  label: string
  before: string
  after: string
}

function formatValue(field: ExerciseForkField, value: ExerciseForkValues[ExerciseForkField]): string {
  if (field === 'secondary_muscle_groups') {
    const list = (value as string[]) ?? []
    return list.length ? list.map((group) => MUSCLE_GROUP_LABELS[group as keyof typeof MUSCLE_GROUP_LABELS] ?? group).join(', ') : '—'
  }
  if (value === null || value === undefined || value === '') return '—'
  if (field === 'demo_poster_file_id') return 'Image personnalisée'
  if (field === 'muscle_group') {
    return MUSCLE_GROUP_LABELS[value as keyof typeof MUSCLE_GROUP_LABELS] ?? String(value)
  }
  if (field === 'equipment') {
    return EQUIPMENT_LABELS[value as keyof typeof EQUIPMENT_LABELS] ?? String(value)
  }
  return String(value)
}

/** Différences champ par champ entre l'exercice de base et une copie. */
export function diffExerciseFork(
  base: ExerciseForkInput,
  fork: ExerciseForkInput,
): ExerciseForkDiffEntry[] {
  const before = toForkValues(base)
  const after = toForkValues(fork)

  return EXERCISE_FORK_FIELDS.flatMap((field) => {
    const a = before[field]
    const b = after[field]
    const same = Array.isArray(a) && Array.isArray(b)
      ? a.length === b.length && a.every((item, index) => item === b[index])
      : a === b
    if (same) return []
    return [{
      field,
      label: EXERCISE_FORK_FIELD_LABELS[field],
      before: formatValue(field, a),
      after: formatValue(field, b),
    }]
  })
}

function sqlLiteral(value: string | null): string {
  return value === null ? 'NULL' : `'${value.replace(/'/g, "''")}'`
}

/**
 * Instruction SQL rejouable (migration / seed) pour une modification validée :
 * met à jour l'exercice de base avec les valeurs « après ».
 */
export function buildExerciseChangeSql(
  exerciseId: string,
  after: ExerciseForkInput,
): string {
  const values = toForkValues(after)
  const secondary = values.secondary_muscle_groups.length
    ? `ARRAY[${values.secondary_muscle_groups.map((group) => sqlLiteral(group)).join(', ')}]::text[]`
    : `'{}'::text[]`

  const equipment = sqlLiteral(values.equipment)
  return [
    'UPDATE public.exercises SET',
    `  name = ${sqlLiteral(values.name)},`,
    `  name_fr = ${sqlLiteral(values.name_fr)},`,
    `  muscle_group = ${sqlLiteral(values.muscle_group)},`,
    `  secondary_muscle_groups = ${secondary},`,
    `  equipment = ${equipment},`,
    `  tracking_mode = ${sqlLiteral(values.tracking_mode)},`,
    `  description_fr = ${sqlLiteral(values.description_fr)},`,
    `  demo_poster_file_id = ${values.demo_poster_file_id ? `${sqlLiteral(values.demo_poster_file_id)}::uuid` : 'NULL'},`,
    `  equipment_options = CASE WHEN ${equipment} IS NULL OR ${equipment} = ANY (equipment_options) THEN equipment_options ELSE array_append(equipment_options, ${equipment}) END`,
    `WHERE id = ${sqlLiteral(exerciseId)};`,
  ].join('\n')
}
