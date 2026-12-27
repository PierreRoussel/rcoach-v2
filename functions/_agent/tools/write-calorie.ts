import { graphqlAsUser } from '../../_exercise/hasura.ts'
import { assertCalorieTarget } from '../bounds.ts'
import type { ToolContext } from './registry.ts'

export async function runSetCalorieTarget(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const daily_calorie_target = assertCalorieTarget(args.daily_calorie_target)

  const data = await graphqlAsUser<{
    insert_nutrition_settings_one: {
      user_id: string
      daily_calorie_target: number | null
    }
  }>(
    `mutation AgentUpsertNutritionSettings($object: nutrition_settings_insert_input!) {
      insert_nutrition_settings_one(
        object: $object
        on_conflict: {
          constraint: nutrition_settings_pkey
          update_columns: [daily_calorie_target]
        }
      ) {
        user_id
        daily_calorie_target
      }
    }`,
    ctx.userId,
    {
      // user_id (preset Hasura) et updated_at (trigger) ne sont pas acceptés en entrée pour le rôle user.
      object: {
        daily_calorie_target,
      },
    },
  )

  return { settings: data.insert_nutrition_settings_one }
}
