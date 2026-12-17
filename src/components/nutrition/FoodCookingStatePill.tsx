import { Pill } from '@/design-system/components/pill'
import { FOOD_COOKING_STATE_LABEL } from '@/lib/nutrition/food-search-result'
import type { FoodCookingState } from '@/lib/nutrition/food-search-tokens'
import { cn } from '@/lib/utils'

/** Puce « Cru » / « Cuit » : l'écart de kcal entre les deux états est souvent ×2 à ×3. */
export function FoodCookingStatePill({
  state,
  className,
}: {
  state: FoodCookingState
  className?: string
}) {
  return (
    <Pill
      tone={state === 'cuit' ? 'accent' : 'secondary'}
      className={cn('shrink-0 px-2 py-0.5 text-[11px]', className)}
    >
      <span data-testid="food-cooking-state">{FOOD_COOKING_STATE_LABEL[state]}</span>
    </Pill>
  )
}
