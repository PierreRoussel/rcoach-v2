import { graphqlUserRequest } from '../../_exercise/hasura.ts'
import type { ToolContext } from './registry.ts'

function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10)
}

export async function runGetDailyNutrition(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const date =
    typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date)
      ? args.date
      : todayUtcDate()

  const data = await graphqlUserRequest<{
    nutrition_settings_by_pk: { daily_calorie_target: number | null } | null
    meal_log_entries: Array<{ calories: number | null }>
  }>(
    `query AgentNutritionDay($userId: uuid!, $date: date!) {
      nutrition_settings_by_pk(user_id: $userId) {
        daily_calorie_target
      }
      meal_log_entries(
        where: { user_id: { _eq: $userId }, logged_date: { _eq: $date } }
      ) {
        calories
      }
    }`,
    ctx.accessToken,
    { userId: ctx.userId, date },
  )

  const calories = data.meal_log_entries.reduce(
    (sum, row) => sum + (typeof row.calories === 'number' ? row.calories : 0),
    0,
  )
  const target = data.nutrition_settings_by_pk?.daily_calorie_target ?? null

  return {
    date,
    calories_total: Math.round(calories),
    daily_calorie_target: target,
    remaining:
      typeof target === 'number' ? Math.round(target - calories) : null,
  }
}
