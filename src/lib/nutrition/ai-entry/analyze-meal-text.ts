import type { NhostClient } from '@nhost/nhost-js'

import { NhostFunctionError, postNhostFunction } from '@/lib/nhost/function-request'
import {
  AI_MEAL_TEXT_DAILY_QUOTA,
  AI_MEAL_TEXT_MAX_LENGTH,
  aiMealAnalysisResponseSchema,
  type AiMealAnalysisResponse,
} from '@/lib/nutrition/ai-entry/contract'
import type { MealType } from '@/lib/nutrition/types'

export const AI_MEAL_UNAVAILABLE_MESSAGE = 'Analyse indisponible, ajoute tes aliments manuellement.'
export const AI_MEAL_QUOTA_MESSAGE = `Tu as utilisé tes ${AI_MEAL_TEXT_DAILY_QUOTA} analyses du jour, reviens demain.`

export type AiMealErrorKind = 'quota' | 'offline' | 'unavailable' | 'invalid'

export class AiMealEntryError extends Error {
  readonly kind: AiMealErrorKind

  constructor(kind: AiMealErrorKind, message: string) {
    super(message)
    this.name = 'AiMealEntryError'
    this.kind = kind
  }
}

function isQuotaPayload(payload: unknown) {
  return Boolean(payload && typeof payload === 'object' && (payload as { remaining?: unknown }).remaining === 0)
}

/** Valide la réponse de la fonction. Lève AiMealEntryError('invalid') si elle ne respecte pas le contrat. */
export function parseAiMealResponse(payload: unknown): AiMealAnalysisResponse {
  const parsed = aiMealAnalysisResponseSchema.safeParse(payload)
  if (!parsed.success) {
    throw new AiMealEntryError('invalid', AI_MEAL_UNAVAILABLE_MESSAGE)
  }
  return parsed.data
}

/** Appelle la fonction `analyze-meal-text` (en ligne uniquement). */
export async function analyzeMealText(
  nhost: NhostClient,
  input: { text: string; mealType?: MealType },
  options: { isOnline?: boolean } = {},
): Promise<AiMealAnalysisResponse> {
  const online = options.isOnline ?? (typeof navigator === 'undefined' || navigator.onLine)
  if (!online) throw new AiMealEntryError('offline', AI_MEAL_UNAVAILABLE_MESSAGE)

  const text = input.text.trim()
  if (!text || text.length > AI_MEAL_TEXT_MAX_LENGTH) {
    throw new AiMealEntryError('invalid', `Décris ton repas en ${AI_MEAL_TEXT_MAX_LENGTH} caractères maximum.`)
  }

  const token = nhost.getUserSession()?.accessToken
  if (!token) throw new AiMealEntryError('unavailable', 'Session expirée, reconnecte-toi.')

  let payload: unknown
  try {
    payload = await postNhostFunction<unknown>(token, 'analyze-meal-text', {
      text,
      mealType: input.mealType,
      locale: 'fr',
    })
  } catch (error) {
    if (error instanceof NhostFunctionError && error.status === 429 && isQuotaPayload(error.payload)) {
      throw new AiMealEntryError('quota', AI_MEAL_QUOTA_MESSAGE)
    }
    throw new AiMealEntryError('unavailable', AI_MEAL_UNAVAILABLE_MESSAGE)
  }

  return parseAiMealResponse(payload)
}
