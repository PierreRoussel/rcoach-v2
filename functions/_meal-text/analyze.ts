/** Appel IA d'un repas décrit en texte ; partagé par la fonction et `scripts/eval-meal-analysis.ts`. */
import type Anthropic from '@anthropic-ai/sdk'

import { isFailedStopReason } from '../_meal-analysis/output.ts'
import {
  buildMealTextUserMessage,
  MEAL_ANALYSIS_OUTPUT_SCHEMA,
  MEAL_ANALYSIS_SYSTEM_PROMPT,
} from '../_meal-analysis/prompt.ts'
import { AI_FUNCTIONS_MODEL, isAnthropicUnavailableError } from '../_shared/anthropic.ts'
import { MealTextError, UNAVAILABLE_MESSAGE, type MealTextRequest } from './handler.ts'

const MODEL_TIMEOUT_MS = 9_000

export async function analyzeMealText(client: Anthropic, input: MealTextRequest) {
  try {
    const response = await client.beta.messages.create(
      {
        model: AI_FUNCTIONS_MODEL,
        max_tokens: 4000,
        output_config: {
          effort: 'low',
          format: { type: 'json_schema', schema: MEAL_ANALYSIS_OUTPUT_SCHEMA },
        },
        system: [
          { type: 'text', text: MEAL_ANALYSIS_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
        ],
        messages: [{ role: 'user', content: buildMealTextUserMessage(input.text, input.mealType) }],
      } as Anthropic.Beta.MessageCreateParamsNonStreaming,
      { timeout: MODEL_TIMEOUT_MS, maxRetries: 0 },
    )

    if (isFailedStopReason(response.stop_reason)) throw new MealTextError(422, UNAVAILABLE_MESSAGE)

    return response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
  } catch (error) {
    if (error instanceof MealTextError) throw error
    throw new MealTextError(isAnthropicUnavailableError(error) ? 503 : 502, UNAVAILABLE_MESSAGE)
  }
}
