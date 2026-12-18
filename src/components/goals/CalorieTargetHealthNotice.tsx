import { FeedbackMessage } from '@/components/ui/feedback-message'
import { calorieTargetWarnings, HEALTH_PROFESSIONAL_REFERRAL } from '@/lib/nutrition/health-guards'
import type { NutritionSex } from '@/lib/nutrition/types'

type CalorieTargetHealthNoticeProps = {
  calories: number
  tdee: number
  weightKg: number
  sex: NutritionSex | null | undefined
}

/**
 * Avertit (sans bloquer) quand une cible saisie à la main passe sous le plancher
 * calorique ou ferait perdre plus de 1 % du poids par semaine (SPEC-LEGAL-004).
 */
export function CalorieTargetHealthNotice(props: CalorieTargetHealthNoticeProps) {
  const warnings = calorieTargetWarnings(props)
  if (warnings.length === 0) return null

  return (
    <div className="space-y-2" data-testid="calorie-target-health-notice">
      {warnings.map((warning) => (
        <FeedbackMessage key={warning.kind} variant="info" data-warning={warning.kind}>
          {warning.message}
        </FeedbackMessage>
      ))}
      <p className="text-sm text-muted-foreground">{HEALTH_PROFESSIONAL_REFERRAL}</p>
    </div>
  )
}
