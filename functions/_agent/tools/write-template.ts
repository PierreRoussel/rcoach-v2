import { graphqlUserRequest } from '../../_exercise/hasura.ts'
import {
  BoundsError,
  TEMPLATE_MAX_EXERCISES,
  TEMPLATE_MAX_SETS_PER_EXERCISE,
} from '../bounds.ts'
import type { ToolContext } from './registry.ts'

type TemplateExerciseInput = {
  exercise_id: string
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
      sort_order: ex.position ?? i,
      sets: ex.sets ?? [],
    })),
  }

  if (dryRun) {
    return { preview, persisted: false }
  }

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
      },
    },
  )

  const templateId = template.insert_workout_templates_one.id
  const lineObjects = exercises.map((ex, i) => ({
    template_id: templateId,
    exercise_id: ex.exercise_id,
    sort_order: ex.position ?? i,
    workout_template_sets: {
      data: (ex.sets ?? []).map((set, setIndex) => ({
        set_index: setIndex,
        reps: set.reps ?? null,
        weight_kg: set.weight_kg ?? null,
        rest_seconds: set.rest_seconds ?? null,
      })),
    },
  }))

  await graphqlUserRequest(
    `mutation AgentInsertTemplateExercises(
      $objects: [workout_template_exercises_insert_input!]!
    ) {
      insert_workout_template_exercises(objects: $objects) {
        affected_rows
      }
    }`,
    ctx.accessToken,
    { objects: lineObjects },
  )

  return {
    template: template.insert_workout_templates_one,
    persisted: true,
  }
}
