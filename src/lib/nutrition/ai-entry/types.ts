import type { AiMealItem } from '@/lib/nutrition/ai-entry/contract'
import type { Food } from '@/lib/nutrition/types'

export type { AiMealItem }

/** Une ligne de la revue : aliment proposé (catalogue) ou repli sans correspondance. */
export type AiMealMatch = {
  key: string
  item: AiMealItem
  food: Food | null
  alternatives: Food[]
  grams: number
  kcal: number
  /** Confiance basse ou quantité estimée : grammes surlignés « à vérifier ». */
  needsReview: boolean
  selected: boolean
  /** Repli « Saisie rapide » : kcal estimées par l'IA, sans aliment catalogue. */
  quickEntry: boolean
  /** Poids estimé sur la photo très éloigné des portions usuelles (jamais corrigé de force). */
  unusualPortion?: boolean
}
