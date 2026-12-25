/**
 * Coût des analyses photo, en micro-dollars (1 $ = 1 000 000).
 * 1 $ par million de tokens = 1 micro-dollar par token.
 */
export type ModelPrice = {
  input: number
  cacheWrite: number
  cacheRead: number
  output: number
}

/** Tarifs Anthropic en $ par million de tokens. À compléter avant tout changement de modèle. */
const MODEL_PRICES: Record<string, ModelPrice> = {
  // Prompts jusqu'à 100 000 tokens, très au-dessus d'une analyse de repas.
  'claude-haiku-5-5': { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 },
  'claude-sonnet-5-6': { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
}

export function modelPrice(model: string): ModelPrice {
  const price = MODEL_PRICES[model]
  if (!price) throw new Error(`Tarif inconnu pour le modèle ${model}.`)
  return price
}

export type TokenUsage = {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}

export function usageCostMicroUsd(model: string, usage: TokenUsage) {
  const price = modelPrice(model)
  return Math.ceil(
    usage.input_tokens * price.input +
      (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
      (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
      usage.output_tokens * price.output,
  )
}

const IMAGE_PATCH_PX = 28

export function imageTokens(width: number, height: number) {
  return Math.ceil(width / IMAGE_PATCH_PX) * Math.ceil(height / IMAGE_PATCH_PX)
}

/** Majorant volontaire : le français fait plutôt 3 à 4 caractères par token. */
const MIN_CHARS_PER_TOKEN = 2
/** Consignes que l'API ajoute pour la sortie structurée, en plus du schéma. */
const REQUEST_OVERHEAD_TOKENS = 1_000

/** Coût maximal d'un appel, réservé avant de l'envoyer. */
export function maxCallCostMicroUsd(input: {
  model: string
  promptChars: number
  image: { width: number; height: number }
  maxOutputTokens: number
}) {
  const price = modelPrice(input.model)
  const inputTokens =
    Math.ceil(input.promptChars / MIN_CHARS_PER_TOKEN) +
    REQUEST_OVERHEAD_TOKENS +
    imageTokens(input.image.width, input.image.height)
  return Math.ceil(inputTokens * price.cacheWrite + input.maxOutputTokens * price.output)
}

export const DEFAULT_PHOTO_MONTHLY_BUDGET_USD = 10

/** Plafond global du mois (secret AI_PHOTO_MONTHLY_BUDGET_USD, 0 = tout bloquer). */
export function photoMonthlyBudgetMicroUsd(raw = process.env.AI_PHOTO_MONTHLY_BUDGET_USD) {
  const value = raw?.trim() ? Number(raw.trim().replace(',', '.')) : DEFAULT_PHOTO_MONTHLY_BUDGET_USD
  const usd = Number.isFinite(value) && value >= 0 ? value : DEFAULT_PHOTO_MONTHLY_BUDGET_USD
  return Math.round(usd * 1_000_000)
}
