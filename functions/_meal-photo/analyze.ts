/** Appel IA d'une photo de repas ; partagé par la fonction et `scripts/eval-meal-analysis.ts`. */
import Anthropic from '@anthropic-ai/sdk'

import {
  buildMealPhotoUserMessage,
  MEAL_ANALYSIS_OUTPUT_SCHEMA,
  MEAL_ANALYSIS_SYSTEM_PROMPT,
} from '../_meal-analysis/prompt.ts'
import { AI_MEAL_PHOTO_MODEL, isAnthropicUnavailableError } from '../_shared/anthropic.ts'
import { maxCallCostMicroUsd } from './cost.ts'
import { PhotoModelError, type PhotoModelResult } from './handler.ts'
import type { MealPhotoRequest } from './request.ts'

const MAX_OUTPUT_TOKENS = 4_000
const MODEL_TIMEOUT_MS = 25_000

export function mealPhotoMaxCost(input: MealPhotoRequest) {
  return maxCallCostMicroUsd({
    model: AI_MEAL_PHOTO_MODEL,
    promptChars:
      MEAL_ANALYSIS_SYSTEM_PROMPT.length +
      JSON.stringify(MEAL_ANALYSIS_OUTPUT_SCHEMA).length +
      buildMealPhotoUserMessage(input.note, input.mealType).length,
    image: input,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  })
}

export async function analyzeMealPhoto(client: Anthropic, input: MealPhotoRequest): Promise<PhotoModelResult> {
  try {
    const response = await client.beta.messages.create(
      {
        model: AI_MEAL_PHOTO_MODEL,
        max_tokens: MAX_OUTPUT_TOKENS,
        output_config: {
          effort: 'medium',
          format: { type: 'json_schema', schema: MEAL_ANALYSIS_OUTPUT_SCHEMA },
        },
        system: [
          { type: 'text', text: MEAL_ANALYSIS_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
        ],
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: input.image } },
              { type: 'text', text: buildMealPhotoUserMessage(input.note, input.mealType) },
            ],
          },
        ],
      } as Anthropic.Beta.MessageCreateParamsNonStreaming,
      { timeout: MODEL_TIMEOUT_MS, maxRetries: 0 },
    )
    return {
      raw: response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join(''),
      stopReason: response.stop_reason,
      usage: response.usage,
    }
  } catch (error) {
    // Réponse HTTP d'erreur : rien n'a été généré. Délai ou coupure réseau : facturation possible.
    const rejected = error instanceof Anthropic.APIError && typeof error.status === 'number'
    throw new PhotoModelError(isAnthropicUnavailableError(error) ? 503 : 502, !rejected)
  }
}
