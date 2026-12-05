import { graphqlUserRequest } from '../../_exercise/hasura.ts'
import type { ToolContext } from './registry.ts'

export async function runGetWeightSeries(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const limit =
    typeof args.limit === 'number' && Number.isFinite(args.limit)
      ? Math.min(365, Math.max(1, Math.round(args.limit)))
      : 90

  const data = await graphqlUserRequest<{
    weight_entries: Array<{ id: string; weight_kg: number; logged_at: string }>
  }>(
    `query AgentWeightEntries($userId: uuid!, $limit: Int!) {
      weight_entries(
        where: { user_id: { _eq: $userId } }
        order_by: { logged_at: desc }
        limit: $limit
      ) {
        id
        weight_kg
        logged_at
      }
    }`,
    ctx.accessToken,
    { userId: ctx.userId, limit },
  )

  return { entries: data.weight_entries }
}
