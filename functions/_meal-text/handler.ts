/**
 * Logique de la fonction `analyze-meal-text`, dépendances injectées pour les tests.
 * Le texte de l'utilisateur n'est ni stocké ni journalisé.
 */
import {
  AI_MEAL_TEXT_DAILY_QUOTA,
  AI_MEAL_TEXT_MAX_LENGTH,
  aiMealAnalysisSchema,
  remainingAiMealAnalyses,
  startOfParisDay,
  type AiMealAnalysis,
} from '../../src/lib/nutrition/ai-entry/contract.ts'

const MEAL_TYPES = ['breakfast', 'lunch', 'snack', 'dinner'] as const

export type MealTextRequest = { text: string; mealType: (typeof MEAL_TYPES)[number] | null }

export class MealTextError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
    this.name = 'MealTextError'
  }
}

export const QUOTA_REACHED_MESSAGE = `Tu as utilisé tes ${AI_MEAL_TEXT_DAILY_QUOTA} analyses du jour, reviens demain.`
export const UNAVAILABLE_MESSAGE = 'Analyse indisponible, ajoute tes aliments manuellement.'

export function parseMealTextRequest(body: unknown): MealTextRequest {
  const payload = (typeof body === 'string' ? safeJson(body) : body) as Record<string, unknown> | null
  if (!payload || typeof payload !== 'object') {
    throw new MealTextError(400, 'Corps de requête invalide.')
  }

  const text = typeof payload.text === 'string' ? payload.text.trim() : ''
  if (!text) throw new MealTextError(400, 'Décris ton repas.')
  if (text.length > AI_MEAL_TEXT_MAX_LENGTH) {
    throw new MealTextError(413, `Texte trop long (${AI_MEAL_TEXT_MAX_LENGTH} caractères max).`)
  }

  const mealType = MEAL_TYPES.find((value) => value === payload.mealType) ?? null
  return { text, mealType }
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

/** Valide la sortie du modèle (schéma strict, 20 aliments max). Null si illisible. */
export function parseModelOutput(raw: string): AiMealAnalysis | null {
  const json = safeJson(raw)
  const parsed = aiMealAnalysisSchema.safeParse(json)
  return parsed.success ? parsed.data : null
}

export type MealTextDeps = {
  readUserId: (headers: Record<string, string | string[] | undefined>) => Promise<string | null>
  /**
   * Réserve atomiquement une analyse (P2-15) : renvoie l'id réservé et le nombre
   * d'analyses déjà consommées avant elle, ou null si le quota est atteint.
   */
  reserveUsage: (userId: string, since: string, limit: number) => Promise<{ id: string; used: number } | null>
  /** Annule une réservation (analyse échouée : le quota n'est pas consommé). */
  releaseUsage: (reservationId: string) => Promise<void>
  /** Renvoie le texte JSON produit par le modèle. Lève MealTextError(503) si non configuré. */
  analyze: (input: MealTextRequest) => Promise<string>
  now?: () => Date
}

export type MealTextResult = { status: number; body: Record<string, unknown> }

export async function handleMealText(
  deps: MealTextDeps,
  req: { headers: Record<string, string | string[] | undefined>; body?: unknown },
): Promise<MealTextResult> {
  const userId = await deps.readUserId(req.headers).catch(() => null)
  if (!userId) return { status: 401, body: { error: 'Non authentifié.' } }

  let input: MealTextRequest
  let reservation: { id: string; used: number } | null
  try {
    input = parseMealTextRequest(req.body)
    reservation = await deps.reserveUsage(
      userId,
      startOfParisDay(deps.now?.() ?? new Date()),
      AI_MEAL_TEXT_DAILY_QUOTA,
    )
  } catch (error) {
    if (error instanceof MealTextError) return { status: error.statusCode, body: { error: error.message } }
    return { status: 503, body: { error: UNAVAILABLE_MESSAGE } }
  }

  if (!reservation) {
    return { status: 429, body: { error: QUOTA_REACHED_MESSAGE, remaining: 0 } }
  }

  const release = () => deps.releaseUsage(reservation.id).catch(() => undefined)
  let raw: string
  try {
    raw = await deps.analyze(input)
  } catch (error) {
    await release()
    // Erreur / timeout du modèle : ne consomme pas le quota.
    if (error instanceof MealTextError) return { status: error.statusCode, body: { error: error.message } }
    return { status: 503, body: { error: UNAVAILABLE_MESSAGE } }
  }

  const analysis = parseModelOutput(raw)
  if (!analysis) {
    await release()
    return { status: 502, body: { error: UNAVAILABLE_MESSAGE } }
  }

  // Réponse valide (y compris 0 aliment) : la réservation reste consommée.
  return {
    status: 200,
    body: { items: analysis.items, remaining: remainingAiMealAnalyses(reservation.used + 1) },
  }
}
