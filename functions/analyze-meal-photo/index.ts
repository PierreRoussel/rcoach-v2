/**
 * POST /analyze-meal-photo — reconnaît les aliments d'une photo de repas.
 * Les kcal viennent du catalogue côté client, comme pour `analyze-meal-text`.
 * Trois barrières de coût avant l'appel IA : quota, essais du mois, plafond global
 * (voir _meal-photo/handler.ts). Coupure manuelle : AI_MEAL_PHOTO_ENABLED=false.
 */
import { consumePersistentRateLimit } from '../_agent/rate-limit.ts'
import { readBearerToken, readUserIdFromAccessToken } from '../_billing/auth.ts'
import { analyzeMealPhoto, mealPhotoMaxCost } from '../_meal-photo/analyze.ts'
import { photoMonthlyBudgetMicroUsd } from '../_meal-photo/cost.ts'
import { handleMealPhoto, PhotoModelError } from '../_meal-photo/handler.ts'
import { finalizePhoto, readIsPremium, readPhotoUsage, reservePhoto } from '../_meal-photo/usage.ts'
import { AI_MEAL_PHOTO_MODEL, sharedAnthropicClient } from '../_shared/anthropic.ts'
import { applyFunctionCors, handleFunctionCorsPreflight } from '../_shared/cors.ts'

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

const CALLS_PER_MINUTE = { analyze: 5, quota: 30 } as const

export default async function analyzeMealPhotoFunction(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return
  applyFunctionCors(req, res)

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const result = await handleMealPhoto(
    {
      model: AI_MEAL_PHOTO_MODEL,
      budgetMicroUsd: photoMonthlyBudgetMicroUsd(),
      isEnabled: () =>
        process.env.AI_MEAL_PHOTO_ENABLED?.trim().toLowerCase() !== 'false' && sharedAnthropicClient() !== null,
      readUserId: async (headers) => {
        const token = readBearerToken(headers)
        return token ? readUserIdFromAccessToken(token) : null
      },
      allowCall: async (userId, kind) =>
        (
          await consumePersistentRateLimit(`analyze-meal-photo:${kind}:${userId}`, {
            limit: CALLS_PER_MINUTE[kind],
            windowMs: 60_000,
          })
        ).ok,
      readIsPremium,
      readUsage: readPhotoUsage,
      maxCost: mealPhotoMaxCost,
      reserve: reservePhoto,
      finalize: (id, finalization) => finalizePhoto(id, AI_MEAL_PHOTO_MODEL, finalization),
      analyze: (input) => {
        const client = sharedAnthropicClient()
        if (!client) throw new PhotoModelError(503, false)
        return analyzeMealPhoto(client, input)
      },
    },
    req,
  )
  res.status(result.status).json(result.body)
}
