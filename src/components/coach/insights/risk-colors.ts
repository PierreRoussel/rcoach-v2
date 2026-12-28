import { RC } from '@/components/workout/recap/colors'
import type { RiskLevel } from '@/lib/coach/client-insights'

export const RISK_COLORS: Record<RiskLevel, string> = {
  ok: RC.green,
  watch: RC.gold,
  risk: RC.pink,
}

/** Même code couleur pour un libellé : l'or des pictos (3:1) est trop clair en texte (AA, 4,5:1). */
export const RISK_TEXT_COLORS: Record<RiskLevel, string> = {
  ...RISK_COLORS,
  watch: RC.goldText,
}
