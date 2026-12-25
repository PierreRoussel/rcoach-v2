import {
  aiMealAnalysisSchema,
  type AiMealAnalysis,
  type AiMealItem,
} from '../../src/lib/nutrition/ai-entry/contract.ts'
import { findFoodReference } from '../../src/lib/nutrition/ai-entry/food-reference.ts'

/** Raisons d'arrêt où la sortie ne doit pas être utilisée. */
const FAILED_STOP_REASONS = new Set(['refusal', 'max_tokens', 'schema_enforcement_failed'])

export function isFailedStopReason(stopReason: string | null | undefined) {
  return Boolean(stopReason && FAILED_STOP_REASONS.has(stopReason))
}

/**
 * Remet la sortie du modèle en cohérence avec l'entrée : clé inconnue → null, pas
 * de poids « exact » sans texte de l'utilisateur, pas de poids « vu » sans photo.
 */
function normalizeItem(item: AiMealItem, input: { photo: boolean; hasText: boolean }): AiMealItem {
  const foodKey = findFoodReference(item.foodKey)?.key ?? null
  let gramsSource = item.gramsSource
  if (gramsSource === 'explicit' && !input.hasText) gramsSource = 'visual'
  if (gramsSource === 'visual' && !input.photo) gramsSource = 'portion'
  return {
    ...item,
    foodKey,
    gramsSource,
    kcal100Estimate: foodKey ? null : (item.kcal100Estimate ?? null),
  }
}

/** Valide la sortie du modèle (schéma strict, 20 aliments max). Null si illisible. */
export function parseMealAnalysis(
  raw: string,
  input: { photo: boolean; hasText: boolean },
): AiMealAnalysis | null {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return null
  }
  const parsed = aiMealAnalysisSchema.safeParse(json)
  if (!parsed.success) return null
  return { items: parsed.data.items.map((item) => normalizeItem(item, input)) }
}
