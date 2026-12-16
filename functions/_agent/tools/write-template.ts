import { graphqlUserRequest } from '../../_exercise/hasura.ts'
import {
  BoundsError,
  TEMPLATE_MAX_EXERCISES,
  TEMPLATE_MAX_SETS_PER_EXERCISE,
} from '../bounds.ts'
import type { ToolContext } from './registry.ts'

/** Équipements acceptés partout ; ez_bar / smith_machine / trap_bar seulement via `equipment_options`. */
const LINE_EQUIPMENT_V1 = new Set([
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
])

type TemplateExerciseInput = {
  exercise_id: string
  equipment?: string
  position?: number
  sets?: Array<{
    reps?: number
    weight_kg?: number
    rest_seconds?: number
  }>
}

function parseExercises(raw: unknown): TemplateExerciseInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BoundsError(400, 'Au moins un exercice est requis.')
  }
  if (raw.length > TEMPLATE_MAX_EXERCISES) {
    throw new BoundsError(400, `Trop d’exercices (max ${TEMPLATE_MAX_EXERCISES}).`)
  }
  return raw.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new BoundsError(400, `Exercice #${index + 1} invalide.`)
    }
    const row = item as Record<string, unknown>
    if (typeof row.exercise_id !== 'string' || !row.exercise_id) {
      throw new BoundsError(400, `exercise_id manquant (#${index + 1}).`)
    }
    const sets = Array.isArray(row.sets) ? row.sets : []
    if (sets.length > TEMPLATE_MAX_SETS_PER_EXERCISE) {
      throw new BoundsError(
        400,
        `Trop de séries sur l’exercice #${index + 1} (max ${TEMPLATE_MAX_SETS_PER_EXERCISE}).`,
      )
    }
    return {
      exercise_id: row.exercise_id,
      equipment:
        typeof row.equipment === 'string' && row.equipment.trim()
          ? row.equipment.trim().toLowerCase()
          : undefined,
      position: typeof row.position === 'number' ? row.position : index,
      sets: sets.map((set) => {
        const s = (set ?? {}) as Record<string, unknown>
        return {
          reps: typeof s.reps === 'number' ? s.reps : undefined,
          weight_kg: typeof s.weight_kg === 'number' ? s.weight_kg : undefined,
          rest_seconds: typeof s.rest_seconds === 'number' ? s.rest_seconds : undefined,
        }
      }),
    }
  })
}

export async function runCreateOrUpdateTemplate(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const name = typeof args.name === 'string' ? args.name.trim() : ''
  if (!name) {
    throw new BoundsError(400, 'Nom de template requis.')
  }
  const exercises = parseExercises(args.exercises)
  const dryRun = args.dry_run !== false

  const preview = {
    name,
    dry_run: dryRun,
    exercises: exercises.map((ex, i) => ({
      exercise_id: ex.exercise_id,
      equipment: ex.equipment ?? null,
      sort_order: ex.position ?? i,
      sets: ex.sets ?? [],
    })),
  }

  if (dryRun) {
    return { preview, persisted: false }
  }

  // Équipement par ligne : celui demandé, sinon celui du catalogue.
  const catalog = await graphqlUserRequest<{
    exercises: Array<{ id: string; equipment: string | null; equipment_options: string[] | null }>
  }>(
    `query AgentTemplateExerciseEquipment($ids: [uuid!]!) {
      exercises(where: { id: { _in: $ids } }) {
        id
        equipment
        equipment_options
      }
    }`,
    ctx.accessToken,
    { ids: [...new Set(exercises.map((ex) => ex.exercise_id))] },
  )
  const catalogById = new Map(catalog.exercises.map((exercise) => [exercise.id, exercise]))
  /** Équipement demandé seulement s'il est connu ; v2 seulement s'il est dans les options. */
  const lineEquipment = (ex: TemplateExerciseInput) => {
    const exercise = catalogById.get(ex.exercise_id)
    const fallback = exercise?.equipment ?? 'other'
    const requested = ex.equipment
    if (!requested) return fallback
    if (exercise?.equipment_options?.includes(requested)) return requested
    return LINE_EQUIPMENT_V1.has(requested) ? requested : fallback
  }

  // Modèle + lignes en une seule mutation imbriquée : pas de modèle vide si les lignes échouent.
  const template = await graphqlUserRequest<{
    insert_workout_templates_one: { id: string; name: string }
  }>(
    `mutation AgentInsertTemplate($object: workout_templates_insert_input!) {
      insert_workout_templates_one(object: $object) {
        id
        name
      }
    }`,
    ctx.accessToken,
    {
      object: {
        name,
        default_rest_seconds: 90,
        workout_template_exercises: {
          data: exercises.map((ex, i) => ({
            exercise_id: ex.exercise_id,
            equipment: lineEquipment(ex),
            sort_order: ex.position ?? i,
            workout_template_sets: {
              data: (ex.sets ?? []).map((set, setIndex) => ({
                set_index: setIndex,
                reps: set.reps ?? null,
                weight_kg: set.weight_kg ?? null,
                rest_seconds: set.rest_seconds ?? null,
              })),
            },
          })),
        },
      },
    },
  )

  return {
    template: template.insert_workout_templates_one,
    persisted: true,
  }
}
