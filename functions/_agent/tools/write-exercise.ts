import { graphqlAsUser } from '../../_exercise/hasura.ts'
import { BoundsError } from '../bounds.ts'
import type { ToolContext } from './registry.ts'
import { TEMPLATE_TRACKING_MODES } from './write-template.ts'

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export async function runFindOrCreateExercise(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const name = typeof args.name === 'string' ? args.name.trim() : ''
  if (!name) {
    throw new BoundsError(400, 'Nom d’exercice requis.')
  }
  const name_fr =
    typeof args.name_fr === 'string' && args.name_fr.trim()
      ? args.name_fr.trim()
      : name
  const needle = normalizeName(name_fr)

  const data = await graphqlAsUser<{
    exercises: Array<{
      id: string
      name: string
      name_fr: string | null
      muscle_group: string | null
      equipment: string | null
    }>
  }>(
    `query AgentSearchExercises($q: String!) {
      exercises(
        where: {
          _or: [
            { name: { _ilike: $q } }
            { name_fr: { _ilike: $q } }
          ]
        }
        limit: 20
      ) {
        id
        name
        name_fr
        muscle_group
        equipment
      }
    }`,
    ctx.userId,
    { q: `%${name_fr.replace(/[%_]/g, '')}%` },
  )

  const exact = data.exercises.filter((row) => {
    const fr = row.name_fr ? normalizeName(row.name_fr) : ''
    const en = normalizeName(row.name)
    return fr === needle || en === needle
  })

  if (exact.length === 1) {
    return { exercise: exact[0], created: false }
  }
  if (exact.length > 1) {
    throw Object.assign(new BoundsError(400, 'Plusieurs exercices correspondent.'), {
      candidates: exact.map((row) => ({ id: row.id, name: row.name_fr ?? row.name })),
    })
  }

  const fuzzy = data.exercises.filter((row) => {
    const fr = row.name_fr ? normalizeName(row.name_fr) : ''
    const en = normalizeName(row.name)
    return fr.includes(needle) || en.includes(needle) || needle.includes(fr) || needle.includes(en)
  })

  if (fuzzy.length > 1) {
    throw Object.assign(new BoundsError(400, 'Plusieurs exercices similaires — précisez un id.'), {
      candidates: fuzzy.map((row) => ({ id: row.id, name: row.name_fr ?? row.name })),
    })
  }
  if (fuzzy.length === 1) {
    return { exercise: fuzzy[0], created: false }
  }

  const created = await graphqlAsUser<{
    insert_exercises_one: {
      id: string
      name: string
      name_fr: string | null
      muscle_group: string | null
      equipment: string | null
    }
  }>(
    `mutation AgentInsertExercise($object: exercises_insert_input!) {
      insert_exercises_one(object: $object) {
        id
        name
        name_fr
        muscle_group
        equipment
      }
    }`,
    ctx.userId,
    {
      object: {
        name,
        name_fr,
        muscle_group: typeof args.muscle_group === 'string' ? args.muscle_group : null,
        equipment: typeof args.equipment === 'string' ? args.equipment : null,
        tracking_mode:
          TEMPLATE_TRACKING_MODES.find((mode) => mode === args.tracking_mode) ?? 'auto',
        is_public: false,
        content_status: 'partial',
      },
    },
  )

  return { exercise: created.insert_exercises_one, created: true }
}
