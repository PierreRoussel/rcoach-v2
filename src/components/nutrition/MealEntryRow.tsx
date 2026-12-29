import { Pencil, Trash2 } from 'lucide-react'

import { FoodInsightPills } from '@/components/nutrition/FoodInsightPills'
import { Button } from '@/components/ui/button'
import { formatMealEntryQuantityFields } from '@/lib/nutrition/meal-entry-display'
import type { FoodInsightSource } from '@/lib/nutrition/food-insights'
import { cn } from '@/lib/utils'

type MealEntryRowProps = {
  name: string
  brand: string | null
  calories: number
  quantityG: number | null
  servings: number | null
  servingLabel: string
  /** Fiche de l'aliment, pour ses pastilles (absente pour un ajout rapide). */
  food?: FoodInsightSource | null
  onSelect?: () => void
  onEdit?: () => void
  onDelete?: () => void
  className?: string
}

export function MealEntryRow({
  name,
  brand,
  calories,
  quantityG,
  servings,
  servingLabel,
  food,
  onSelect,
  onEdit,
  onDelete,
  className,
}: MealEntryRowProps) {
  const quantityLabel = formatMealEntryQuantityFields(quantityG, servings, servingLabel)
  const meta = [brand, quantityLabel].filter(Boolean).join(' · ')

  const mainContent = (
    <>
      <div className="line-clamp-2 break-words font-display text-sm font-bold text-foreground">
        {name}
      </div>
      {meta ? <div className="mt-0.5 truncate text-xs text-muted-foreground">{meta}</div> : null}
      {food ? <FoodInsightPills food={food} max={1} compact className="mt-1.5" /> : null}
    </>
  )

  return (
    <div
      className={cn(
        'flex w-full items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/20 active:bg-muted/30',
        className,
      )}
    >
      {onSelect ? (
        <button
          type="button"
          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-lg"
          onClick={onSelect}
        >
          {mainContent}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{mainContent}</div>
      )}

      {onSelect ? (
        <button
          type="button"
          className="shrink-0 rounded-lg bg-muted px-2.5 py-1 text-xs font-bold tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          onClick={onSelect}
        >
          {Math.round(calories)} Cal
        </button>
      ) : (
        <div className="shrink-0 rounded-lg bg-muted px-2.5 py-1 text-xs font-bold tabular-nums text-foreground">
          {Math.round(calories)} Cal
        </div>
      )}

      <div className="flex shrink-0 items-center gap-0.5">
        {onEdit ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-lg"
            onClick={onEdit}
            aria-label="Modifier la portion"
          >
            <Pencil className="size-4" />
          </Button>
        ) : null}
        {onDelete ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-lg text-muted-foreground hover:text-destructive"
            onClick={onDelete}
            aria-label="Supprimer l'aliment"
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </div>
    </div>
  )
}
