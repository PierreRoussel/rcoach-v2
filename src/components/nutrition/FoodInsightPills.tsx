import { Pill } from '@/design-system/components/pill'
import {
  getFoodInsights,
  type FoodInsightId,
  type FoodInsightSource,
} from '@/lib/nutrition/food-insights'
import { cn } from '@/lib/utils'

type FoodInsightPillsProps = {
  food: FoodInsightSource
  /** Nombre maximal de pastilles (les atouts passent en premier). */
  max?: number
  /** Pastilles déjà dites autrement sur le même écran. */
  exclude?: readonly FoodInsightId[]
  /** Libellés courts ; le libellé complet reste lu par les lecteurs d'écran. */
  compact?: boolean
  className?: string
}

/** Pastilles « Bonne source de protéines », « Peu calorique »… d'un aliment. */
export function FoodInsightPills({ food, max, exclude, compact = false, className }: FoodInsightPillsProps) {
  const insights = getFoodInsights(food)
    .filter((insight) => !exclude?.includes(insight.id))
    .slice(0, max)

  if (insights.length === 0) {
    return null
  }

  return (
    <span className={cn('flex flex-wrap gap-1.5', className)} data-testid="food-insights">
      {insights.map((insight) => (
        <Pill
          key={insight.id}
          tone={insight.tone === 'positive' ? 'secondary' : 'default'}
          className="px-2 py-0.5"
        >
          {compact ? (
            <>
              <span aria-hidden>{insight.shortLabel}</span>
              <span className="sr-only">{insight.label}</span>
            </>
          ) : (
            insight.label
          )}
        </Pill>
      ))}
    </span>
  )
}
