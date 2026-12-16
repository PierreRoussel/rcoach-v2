import { RC } from '@/components/workout/recap/colors'
import type { RiskLevel } from '@/lib/coach/client-insights'

export const RISK_COLORS: Record<RiskLevel, string> = {
  ok: RC.green,
  watch: RC.gold,
  risk: RC.pink,
}
