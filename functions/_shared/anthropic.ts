/**
 * Client Anthropic partagé par les fonctions IA (import de séance, saisie de repas).
 * La clé ANTHROPIC_API_KEY reste côté serveur. Null si elle n'est pas configurée.
 */
import Anthropic from '@anthropic-ai/sdk'

/** Modèle des fonctions IA : Haiku 5.5 (lit les images, coût minimal). */
export const AI_FUNCTIONS_MODEL = 'claude-haiku-5-5'

/** Modèle des photos de repas. Changer de modèle : ajouter son tarif dans _meal-photo/cost.ts. */
export const AI_MEAL_PHOTO_MODEL = 'claude-haiku-5-5'

let client: Anthropic | null = null

export function sharedAnthropicClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return null
  client ??= new Anthropic({ maxRetries: 1, timeout: 60_000 })
  return client
}

export function isAnthropicUnavailableError(error: unknown) {
  return (
    error instanceof Anthropic.RateLimitError ||
    error instanceof Anthropic.InternalServerError ||
    error instanceof Anthropic.APIConnectionError
  )
}
