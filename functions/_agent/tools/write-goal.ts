import { graphqlUserRequest } from '../../_exercise/hasura.ts'
import { assertDeadlineIso, BoundsError } from '../bounds.ts'
import type { ToolContext } from './registry.ts'

export async function runSetWeightGoalDeadline(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const projected_completion_at = assertDeadlineIso(args.projected_completion_at)

  const existing = await graphqlUserRequest<{
    weight_goals_by_pk: { user_id: string } | null
  }>(
    `query AgentGetWeightGoal($userId: uuid!) {
      weight_goals_by_pk(user_id: $userId) { user_id }
    }`,
    ctx.accessToken,
    { userId: ctx.userId },
  )

  if (!existing.weight_goals_by_pk) {
    throw new BoundsError(400, 'Créer un objectif poids d’abord.')
  }

  const data = await graphqlUserRequest<{
    update_weight_goals_by_pk: {
      user_id: string
      projected_completion_at: string | null
    } | null
  }>(
    `mutation AgentUpdateWeightGoalDeadline(
      $userId: uuid!
      $changes: weight_goals_set_input!
    ) {
      update_weight_goals_by_pk(
        pk_columns: { user_id: $userId }
        _set: $changes
      ) {
        user_id
        projected_completion_at
      }
    }`,
    ctx.accessToken,
    {
      userId: ctx.userId,
      changes: {
        projected_completion_at,
        updated_at: new Date().toISOString(),
      },
    },
  )

  return { goal: data.update_weight_goals_by_pk }
}
