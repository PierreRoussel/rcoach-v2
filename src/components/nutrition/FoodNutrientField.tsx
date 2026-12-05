import { TriangleAlert } from 'lucide-react'

import { Label } from '@/components/ui/label'
import { UnitInput } from '@/components/ui/unit-input'
import {
  getFoodNutrientWarning,
  type FoodNutrientFieldKey,
  type FoodNutrientInputValues,
} from '@/lib/nutrition/food-nutrient-warnings'
import { cn } from '@/lib/utils'

type FoodNutrientFieldProps = {
  field: FoodNutrientFieldKey
  label: string
  value: string
  allValues: FoodNutrientInputValues
  hint?: string | null
  /** Unité affichée à droite du champ (text2). */
  unit?: string
  className?: string
  onChange: (value: string) => void
}

export function FoodNutrientField({
  field,
  label,
  value,
  allValues,
  hint,
  unit,
  className,
  onChange,
}: FoodNutrientFieldProps) {
  const warning = hint ?? getFoodNutrientWarning(field, value, allValues)
  const inputId = `food-nutrient-${field}`

  return (
    <div className={cn('min-w-0 space-y-2', className)}>
      <Label htmlFor={inputId} className="text-[13px] font-semibold leading-normal">
        {label}
      </Label>
      <UnitInput
        id={inputId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode="decimal"
        unit={unit}
        aria-invalid={warning ? true : undefined}
        aria-describedby={warning ? `${inputId}-warning` : undefined}
        wrapperClassName={warning ? 'has-[[aria-invalid=true]]:border-flame' : undefined}
        trailing={
          warning ? <TriangleAlert className="size-4 shrink-0 text-flame" aria-hidden /> : null
        }
      />
      {warning ? (
        <p id={`${inputId}-warning`} className="text-xs leading-snug text-flame">
          {warning}
        </p>
      ) : null}
    </div>
  )
}
