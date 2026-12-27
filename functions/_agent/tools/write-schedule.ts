import { graphqlAsUser } from '../../_exercise/hasura.ts'
import { BoundsError } from '../bounds.ts'
import type { ToolContext } from './registry.ts'

export async function runCreateScheduledSession(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const title = typeof args.title === 'string' ? args.title.trim() : ''
  const scheduled_date =
    typeof args.scheduled_date === 'string' ? args.scheduled_date.trim() : ''
  if (!title) {
    throw new BoundsError(400, 'Titre de séance requis.')
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduled_date)) {
    throw new BoundsError(400, 'scheduled_date doit être YYYY-MM-DD.')
  }

  const workout_template_id =
    typeof args.workout_template_id === 'string' && args.workout_template_id
      ? args.workout_template_id
      : null
  const time_local =
    typeof args.time_local === 'string' && args.time_local.trim()
      ? args.time_local.trim()
      : null
  const dryRun = args.dry_run !== false

  if (workout_template_id) {
    const check = await graphqlAsUser<{
      workout_templates_by_pk: { id: string; user_id: string | null } | null
    }>(
      `query AgentTemplateOwned($id: uuid!) {
        workout_templates_by_pk(id: $id) { id user_id }
      }`,
      ctx.userId,
      { id: workout_template_id },
    )
    // user_id NULL = modèle système du catalogue : à importer avant de planifier.
    if (!check.workout_templates_by_pk?.user_id) {
      throw new BoundsError(400, 'Template introuvable.')
    }
  }

  const preview = {
    title,
    scheduled_date,
    time_local,
    workout_template_id,
    dry_run: dryRun,
  }

  if (dryRun) {
    return { preview, persisted: false }
  }

  const data = await graphqlAsUser<{
    insert_scheduled_sessions_one: {
      id: string
      title: string
      scheduled_date: string | null
      workout_template_id: string | null
    }
  }>(
    `mutation AgentInsertScheduled($object: scheduled_sessions_insert_input!) {
      insert_scheduled_sessions_one(object: $object) {
        id
        title
        scheduled_date
        workout_template_id
      }
    }`,
    ctx.userId,
    {
      object: {
        title,
        scheduled_date,
        start_date: scheduled_date,
        time_local,
        workout_template_id,
        recurrence_type: 'once',
        is_active: true,
      },
    },
  )

  return { session: data.insert_scheduled_sessions_one, persisted: true }
}
