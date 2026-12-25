import { Link } from '@tanstack/react-router'
import { Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { UnitInput } from '@/components/ui/unit-input'
import { Pill } from '@/design-system'
import type { AiMealMatch } from '@/lib/nutrition/ai-entry/types'
import { formatCalories } from '@/lib/nutrition/nutrient-math'
import type { Food, MealType } from '@/lib/nutrition/types'
import { cn } from '@/lib/utils'

type AiMealReviewListProps = {
  matches: AiMealMatch[]
  date: string
  mealType: MealType
  onToggle: (key: string, selected: boolean) => void
  onGramsChange: (key: string, grams: number) => void
  onPickFood: (key: string, food: Food) => void
  onSearch: (key: string) => void
  onQuickEntry: (key: string) => void
}

function foodLabel(food: Food) {
  return food.brand ? `${food.name} · ${food.brand}` : food.name
}

export function AiMealReviewList({
  matches,
  date,
  mealType,
  onToggle,
  onGramsChange,
  onPickFood,
  onSearch,
  onQuickEntry,
}: AiMealReviewListProps) {
  return (
    <ul className="space-y-3" aria-label="Aliments reconnus">
      {matches.map((match) => {
        const matched = Boolean(match.food) || match.quickEntry
        // Saisie rapide : grammes modifiables seulement si l'IA a donné une densité calorique.
        const hasGrams = Boolean(match.food) || (match.quickEntry && match.item.kcal100Estimate != null)
        return (
          <li
            key={match.key}
            data-testid="ai-meal-line"
            className={cn('rounded-xl bg-surface p-4 transition-opacity', !match.selected && matched && 'opacity-60')}
          >
            <div className="flex items-start gap-3">
              {matched ? (
                <Checkbox
                  className="mt-1 size-5"
                  checked={match.selected}
                  onCheckedChange={(value) => onToggle(match.key, value === true)}
                  aria-label={`Inclure ${match.item.label}`}
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="text-xs text-text3">« {match.item.label} »</p>
                {match.food ? (
                  <p className="text-[15px] leading-snug font-semibold text-foreground">{foodLabel(match.food)}</p>
                ) : match.quickEntry ? (
                  <p className="text-[15px] leading-snug font-semibold text-foreground">
                    {match.item.label}{' '}
                    <span className="text-xs font-semibold text-brand-accent">estimation IA</span>
                  </p>
                ) : (
                  <p className="text-sm text-text2">Aucun aliment trouvé dans le catalogue.</p>
                )}
              </div>
              {matched ? (
                <span className="shrink-0 pt-4 text-sm font-semibold tabular-nums text-foreground">
                  {formatCalories(match.kcal)} kcal
                </span>
              ) : null}
            </div>

            {hasGrams ? (
              <div className="mt-3 flex items-center gap-3">
                <UnitInput
                  inputMode="decimal"
                  unit="g"
                  aria-label={`Grammes de ${match.item.label}`}
                  value={match.grams > 0 ? String(match.grams) : ''}
                  onChange={(event) => onGramsChange(match.key, Number(event.target.value.replace(',', '.')))}
                  wrapperClassName={cn('h-11 max-w-[140px]', match.needsReview && 'border-accent-ui')}
                  className="tabular-nums"
                />
                {match.needsReview ? (
                  <Pill tone="accent">{match.unusualPortion ? 'Portion inhabituelle, à vérifier' : 'À vérifier'}</Pill>
                ) : null}
              </div>
            ) : null}

            {match.food || !match.quickEntry ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {match.alternatives.map((alternative) => (
                  <Button
                    key={alternative.id}
                    type="button"
                    variant="soft"
                    size="sm"
                    className="max-w-full truncate rounded-xl text-xs font-semibold"
                    onClick={() => onPickFood(match.key, alternative)}
                  >
                    {alternative.name}
                  </Button>
                ))}
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  className="rounded-xl text-xs font-semibold"
                  onClick={() => onSearch(match.key)}
                >
                  <Search className="size-3.5" aria-hidden />
                  {match.food ? 'Autre aliment' : 'Chercher'}
                </Button>
                {!match.food ? (
                  <>
                    <Button variant="soft" size="sm" className="rounded-xl text-xs font-semibold" asChild>
                      <Link to="/app/diet/foods/new" search={{ date, mealType, name: match.item.label }}>
                        Créer l’aliment
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="soft"
                      size="sm"
                      className="rounded-xl text-xs font-semibold"
                      onClick={() => onQuickEntry(match.key)}
                    >
                      Saisie rapide
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
