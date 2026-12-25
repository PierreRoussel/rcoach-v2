/** Lecture et écriture de l'usage photo (table ai_usage_events), secret admin. */
import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import { AI_MEAL_PHOTO_FEATURE } from '../../src/lib/nutrition/ai-entry/contract.ts'
import type { PhotoFinalization, PhotoReservation, PhotoUsage } from './handler.ts'

type CountAggregate = { aggregate: { count: number } | null }
type SumAggregate = { aggregate: { count: number; sum: { cost_micro_usd: number | string | null } | null } | null }

/** Une réservation non finalisée (crash) ne compte plus après 15 minutes, comme côté SQL. */
const PENDING_TTL_MS = 15 * 60_000

export async function readIsPremium(userId: string) {
  const data = await graphqlAdminRequest<{ profiles_by_pk: { is_premium: boolean } | null }>(
    `query MealPhotoPlan($userId: uuid!) { profiles_by_pk(id: $userId) { is_premium } }`,
    { userId },
  )
  return Boolean(data.profiles_by_pk?.is_premium)
}

export async function readPhotoUsage(
  userId: string,
  since: string | null,
  monthStart: string,
): Promise<PhotoUsage> {
  const feature = { _eq: AI_MEAL_PHOTO_FEATURE }
  const pendingSince = new Date(Date.now() - PENDING_TTL_MS).toISOString()
  const data = await graphqlAdminRequest<{ used: CountAggregate; attempts: CountAggregate; month: SumAggregate }>(
    `query MealPhotoUsage(
      $used: ai_usage_events_bool_exp!
      $attempts: ai_usage_events_bool_exp!
      $month: ai_usage_events_bool_exp!
    ) {
      used: ai_usage_events_aggregate(where: $used) { aggregate { count } }
      attempts: ai_usage_events_aggregate(where: $attempts) { aggregate { count } }
      month: ai_usage_events_aggregate(where: $month) { aggregate { count sum { cost_micro_usd } } }
    }`,
    {
      used: {
        user_id: { _eq: userId },
        feature,
        ...(since ? { created_at: { _gte: since } } : {}),
        _or: [
          { status: { _eq: 'success' } },
          { _and: [{ status: { _eq: 'pending' } }, { created_at: { _gt: pendingSince } }] },
        ],
      },
      attempts: { user_id: { _eq: userId }, feature, created_at: { _gte: monthStart } },
      month: { feature, created_at: { _gte: monthStart } },
    },
  )
  return {
    used: data.used.aggregate?.count ?? 0,
    attempts: data.attempts.aggregate?.count ?? 0,
    spentMicroUsd: Number(data.month.aggregate?.sum?.cost_micro_usd ?? 0),
  }
}

export async function reservePhoto(input: PhotoReservation) {
  const data = await graphqlAdminRequest<{ reserve_ai_meal_photo: { id: string }[] }>(
    `mutation ReserveAiMealPhoto(
      $userId: uuid!, $since: timestamptz, $limit: Int!, $attemptLimit: Int!, $cost: bigint!, $budget: bigint!
    ) {
      reserve_ai_meal_photo(args: {
        p_user_id: $userId, p_since: $since, p_limit: $limit,
        p_attempt_limit: $attemptLimit, p_reserved_cost: $cost, p_budget: $budget
      }) { id }
    }`,
    {
      userId: input.userId,
      since: input.since,
      limit: input.limit,
      attemptLimit: input.attemptLimit,
      cost: input.reservedCost,
      budget: input.budget,
    },
  )
  return data.reserve_ai_meal_photo[0]?.id ?? null
}

export async function finalizePhoto(id: string, model: string, result: PhotoFinalization) {
  const usage = result.usage
  await graphqlAdminRequest(
    `mutation FinalizeAiMealPhoto($id: uuid!, $set: ai_usage_events_set_input!) {
      update_ai_usage_events_by_pk(pk_columns: { id: $id }, _set: $set) { id }
    }`,
    {
      id,
      set: {
        status: result.status,
        model,
        latency_ms: result.latencyMs,
        ...(usage
          ? {
              input_tokens:
                usage.input_tokens +
                (usage.cache_creation_input_tokens ?? 0) +
                (usage.cache_read_input_tokens ?? 0),
              output_tokens: usage.output_tokens,
            }
          : {}),
        ...(result.costMicroUsd === undefined ? {} : { cost_micro_usd: result.costMicroUsd }),
      },
    },
  )
}

/** Suivi du mois pour la tuile d'administration. */
export async function readPhotoMonthSummary(monthStart: string, budgetMicroUsd: number) {
  const where = { feature: { _eq: AI_MEAL_PHOTO_FEATURE }, created_at: { _gte: monthStart } }
  const data = await graphqlAdminRequest<{ all: SumAggregate; success: CountAggregate; error: CountAggregate }>(
    `query MealPhotoMonth(
      $all: ai_usage_events_bool_exp!
      $success: ai_usage_events_bool_exp!
      $error: ai_usage_events_bool_exp!
    ) {
      all: ai_usage_events_aggregate(where: $all) { aggregate { count sum { cost_micro_usd } } }
      success: ai_usage_events_aggregate(where: $success) { aggregate { count } }
      error: ai_usage_events_aggregate(where: $error) { aggregate { count } }
    }`,
    {
      all: where,
      success: { ...where, status: { _eq: 'success' } },
      error: { ...where, status: { _eq: 'error' } },
    },
  )
  return {
    spentUsd: Number(data.all.aggregate?.sum?.cost_micro_usd ?? 0) / 1_000_000,
    budgetUsd: budgetMicroUsd / 1_000_000,
    attempts: data.all.aggregate?.count ?? 0,
    success: data.success.aggregate?.count ?? 0,
    errors: data.error.aggregate?.count ?? 0,
  }
}
