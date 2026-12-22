import { format } from 'date-fns'
import { fr } from 'date-fns/locale'

import {
  formatStrengthKg,
  STRENGTH_LIFT_LABELS,
  STRENGTH_LIFTS,
  strengthRankingLabel,
  type StrengthLevels,
  type StrengthRating,
} from '@/lib/strength/strength-level'
import type { StrengthTable } from '@/lib/strength/strength-reference'

/**
 * Charge OU classement, jamais les deux : ensemble, ils permettraient de retrouver
 * le poids de corps avec les tables publiques.
 */
export type StrengthStoryMode = 'loads' | 'ranking'

export type StrengthStoryTile = {
  table: StrengthTable
  name: string
  level: string
  /** Segments pleins, de 1 à 6 (aucune progression partielle). */
  filledSegments: number
  /** Charge ou classement selon le mode ; null : niveau seul. */
  detail: string | null
}

export type StrengthStoryModel = {
  month: string
  lifts: StrengthStoryTile[]
  total: StrengthStoryTile | null
}

/** Contenu exact de l'image : ni poids, ni sexe, ni âge, ni date précise, ni nom. */
export function buildStrengthStory(
  levels: StrengthLevels,
  mode: StrengthStoryMode,
  now: Date,
): StrengthStoryModel {
  const tile = (table: StrengthTable, oneRmKg: number, rating: StrengthRating): StrengthStoryTile => ({
    table,
    name: STRENGTH_LIFT_LABELS[table],
    level: rating.label,
    filledSegments: rating.levelIndex + 1,
    detail:
      mode === 'loads'
        ? `${formatStrengthKg(oneRmKg)}\u00a0kg`
        : strengthRankingLabel(rating.percentile),
  })

  return {
    month: format(now, 'MMMM yyyy', { locale: fr }),
    lifts: STRENGTH_LIFTS.flatMap((lift) => {
      const result = levels.lifts[lift]
      return result?.rating ? [tile(lift, result.oneRmKg, result.rating)] : []
    }),
    total: levels.total?.rating ? tile('total', levels.total.oneRmKg, levels.total.rating) : null,
  }
}

export function hasStrengthLevel(levels: StrengthLevels) {
  return STRENGTH_LIFTS.some((lift) => levels.lifts[lift]?.rating != null)
}

/** Le mode Classement exige au moins un mouvement classé. */
export function canShareRanking(levels: StrengthLevels) {
  return STRENGTH_LIFTS.some(
    (lift) => strengthRankingLabel(levels.lifts[lift]?.rating?.percentile ?? null) != null,
  )
}
