import { graphqlUserRequest } from '../../_exercise/hasura.ts'
import type { ToolContext } from './registry.ts'

export async function runListRecentWorkouts(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const limit =
    typeof args.limit === 'number' && Number.isFinite(args.limit)
      ? Math.min(50, Math.max(1, Math.round(args.limit)))
      : 10

  const data = await graphqlUserRequest<{
    workouts: Array<{
      id: string
      title: string | null
      started_at: string | null
      ended_at: string | null
    }>
  }>(
    `query AgentRecentWorkouts($userId: uuid!, $limit: Int!) {
      workouts(
        where: { user_id: { _eq: $userId }, ended_at: { _is_null: false } }
        order_by: { ended_at: desc }
        limit: $limit
      ) {
        id
        title
        started_at
        ended_at
      }
    }`,
    ctx.accessToken,
    { userId: ctx.userId, limit },
  )

  return { workouts: data.workouts }
}
