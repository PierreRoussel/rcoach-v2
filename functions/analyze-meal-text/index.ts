/**
 * POST /analyze-meal-text — découpe un repas décrit en texte libre en aliments.
 * Les macros viennent toujours du catalogue côté client : le modèle ne fournit
 * que libellé, quantité, grammes estimés et requête de recherche.
 * Quota : 3 analyses réussies / jour (Europe/Paris) / utilisateur (ai_usage_events).
 * Le texte n'est ni stocké ni journalisé.
 */
import { readBearerToken, readUserIdFromAccessToken } from '../_billing/auth.ts'
import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import { consumePersistentRateLimit, rateLimitKey } from '../_agent/rate-limit.ts'
import { sharedAnthropicClient } from '../_shared/anthropic.ts'
import { applyFunctionCors, handleFunctionCorsPreflight } from '../_shared/cors.ts'
import {
  handleMealText,
  MealTextError,
  UNAVAILABLE_MESSAGE,
  type MealTextRequest,
} from '../_meal-text/handler.ts'
import { analyzeMealText } from '../_meal-text/analyze.ts'
import { AI_MEAL_TEXT_FEATURE } from '../../src/lib/nutrition/ai-entry/contract.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
  set?: (header: string, value: string) => FunctionResponse
  setHeader?: (header: string, value: string) => FunctionResponse
  send?: (body?: string) => void
  end?: () => void
}

async function readUserId(headers: FunctionRequest['headers']) {
  const token = readBearerToken(headers)
  return token ? readUserIdFromAccessToken(token) : null
}

/** Réservation atomique côté SQL (verrou par utilisateur) : voir reserve_ai_usage_event. */
async function reserveUsage(userId: string, since: string, limit: number) {
  const data = await graphqlAdminRequest<{ reserve_ai_usage_event: { id: string }[] }>(
    `mutation ReserveAiMealUsage($userId: uuid!, $feature: String!, $since: timestamptz!, $limit: Int!) {
      reserve_ai_usage_event(
        args: { p_user_id: $userId, p_feature: $feature, p_since: $since, p_limit: $limit }
      ) { id }
    }`,
    { userId, feature: AI_MEAL_TEXT_FEATURE, since, limit },
  )
  const reserved = data.reserve_ai_usage_event[0]
  if (!reserved) return null
  const countData = await graphqlAdminRequest<{
    ai_usage_events_aggregate: { aggregate: { count: number } | null }
  }>(
    `query AiMealTextUsage($userId: uuid!, $feature: String!, $since: timestamptz!) {
      ai_usage_events_aggregate(
        where: { user_id: { _eq: $userId }, feature: { _eq: $feature }, created_at: { _gte: $since } }
      ) { aggregate { count } }
    }`,
    { userId, feature: AI_MEAL_TEXT_FEATURE, since },
  )
  const total = countData.ai_usage_events_aggregate.aggregate?.count ?? 1
  return { id: reserved.id, used: Math.max(0, total - 1) }
}

async function releaseUsage(reservationId: string) {
  await graphqlAdminRequest(
    `mutation ReleaseAiUsage($id: uuid!) { delete_ai_usage_events_by_pk(id: $id) { id } }`,
    { id: reservationId },
  )
}

async function analyze(input: MealTextRequest) {
  const client = sharedAnthropicClient()
  if (!client) throw new MealTextError(503, UNAVAILABLE_MESSAGE)
  return analyzeMealText(client, input)
}

export default async function analyzeMealTextFunction(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return
  applyFunctionCors(req, res)

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const token = readBearerToken(req.headers)
  const rate = await consumePersistentRateLimit(
    await rateLimitKey('analyze-meal-text', token ?? 'anonymous'),
    { limit: 10, windowMs: 60_000 },
  )
  if (!rate.ok) {
    res.status(429).json({ error: 'Trop de demandes, réessaie dans une minute.' })
    return
  }

  const result = await handleMealText({ readUserId, reserveUsage, releaseUsage, analyze }, req)
  res.status(result.status).json(result.body)
}
