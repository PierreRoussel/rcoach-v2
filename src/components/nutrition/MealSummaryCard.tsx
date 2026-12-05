import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatCalories } from '@/lib/nutrition/nutrient-math'
import { MEAL_LABELS, type MealType } from '@/lib/nutrition/types'

type MealSummaryCardProps = {
  date: string
  mealType: MealType
  consumedCalories: number
  targetCalories: number
  previewLabel?: string | null
}

export function MealSummaryCard({
  date,
  mealType,
  consumedCalories,
  targetCalories,
  previewLabel,
}: MealSummaryCardProps) {
  const label = MEAL_LABELS[mealType]

  return (
    <Card
      data-meal-type={mealType}
      className="flex-row items-center gap-3 py-3 pr-3 pl-4"
    >
      <Link
        to="/app/diet/meals/$mealType"
        params={{ mealType }}
        search={{ date }}
        className="min-w-0 flex-1"
      >
        <h2 className="text-base font-bold text-foreground">{label}</h2>
        <div className="text-[13px] text-text2">
          {formatCalories(consumedCalories)} / {formatCalories(targetCalories)} kcal
        </div>
        {previewLabel ? (
          <div className="truncate text-xs text-text2">{previewLabel}</div>
        ) : null}
      </Link>

      <Button variant="ghost" size="icon-tonal" asChild>
        <Link
          to="/app/diet/add"
          search={{ date, mealType }}
          aria-label={`Ajouter à ${label.toLowerCase()}`}
        >
          <Plus className="size-5" aria-hidden />
        </Link>
      </Button>
    </Card>
  )
}
