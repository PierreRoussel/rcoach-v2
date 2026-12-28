import { Link } from '@tanstack/react-router'
import { Barcode, Camera, Clock, History, Leaf, Plus, Sparkles, Star, Utensils } from 'lucide-react'

import { FoodCookingStatePill } from '@/components/nutrition/FoodCookingStatePill'
import { FoodInsightPills } from '@/components/nutrition/FoodInsightPills'
import { Button } from '@/components/ui/button'
import { QuickAddIconButton } from '@/components/ui/quick-add-icon-button'
import type { FoodSearchResult } from '@/hooks/useFoodSearch'
import {
  COMMUNITY_FOOD_LABEL,
  RCOACH_FOOD_LABEL,
  foodSearchResultInsightSource,
  foodSearchResultPreviewFood,
  formatFoodDisplayName,
  formatPer100gPreview,
} from '@/lib/nutrition/food-search-result'
import { formatFoodPortionPreview } from '@/lib/nutrition/frequent-portion'
import { resolveQuickAddPortion } from '@/lib/nutrition/portion-options'
import type { MealType } from '@/lib/nutrition/types'
import { cn } from '@/lib/utils'

export type FoodQuickAddState = {
  foodId: string
  status: 'adding' | 'success'
} | null

type FoodSearchListProps = {
  results: FoodSearchResult[]
  favoriteFoodIds?: Set<string>
  onSelect: (result: FoodSearchResult) => void
  onQuickAdd?: (result: FoodSearchResult) => void
  quickAddState?: FoodQuickAddState
  onToggleFavorite?: (result: FoodSearchResult) => void
  emptyLabel?: string
  /** Titre de l'état vide (icône + titre + aide) — sinon simple message. */
  emptyTitle?: string
  /** Action sous l'état vide (ex. « Créer « … » »). */
  emptyAction?: React.ReactNode
  className?: string
}

function formatPortionLine(result: FoodSearchResult) {
  // Résultat Open Food Facts pas encore enregistré : aperçu avec les valeurs qui
  // serviront à créer la fiche, pour afficher la portion réellement ajoutée.
  const food = result.food ?? (result.offDraft ? foodSearchResultPreviewFood(result) : null)

  if (!food) {
    return formatPer100gPreview(result)
  }

  // Même portion que le bouton + (portion fréquente, sinon usuelle « 1 œuf moyen »).
  const { portion, standardLabel } = resolveQuickAddPortion(food, result.quickAddPortion)
  const preview = formatFoodPortionPreview(food, portion)
  return standardLabel ? `1 ${standardLabel} · ${preview}` : preview
}

function QuickAddButton({
  result,
  quickAddState,
  onQuickAdd,
}: {
  result: FoodSearchResult
  quickAddState: FoodQuickAddState
  onQuickAdd: (result: FoodSearchResult) => void
}) {
  const rowStatus = quickAddState?.foodId === result.id ? quickAddState.status : null

  return (
    <QuickAddIconButton
      itemName={result.name}
      rowStatus={rowStatus}
      onQuickAdd={() => onQuickAdd(result)}
    />
  )
}

export function FoodSearchList({
  results,
  favoriteFoodIds,
  onSelect,
  onQuickAdd,
  quickAddState = null,
  onToggleFavorite,
  emptyLabel = 'Aucun aliment trouvé.',
  emptyTitle,
  emptyAction,
  className,
}: FoodSearchListProps) {
  if (results.length === 0 && emptyTitle) {
    return (
      <div
        className={cn('flex flex-col items-center gap-2 px-3 pt-6 text-center', className)}
      >
        <div className="flex size-14 items-center justify-center rounded-full bg-surface text-text2">
          <Utensils className="size-6" aria-hidden />
        </div>
        <h2 className="mt-2 text-base font-bold text-foreground">{emptyTitle}</h2>
        <p className="text-sm leading-[1.45] text-text2">{emptyLabel}</p>
        {emptyAction ? <div className="mt-2 w-full max-w-xs">{emptyAction}</div> : null}
      </div>
    )
  }

  if (results.length === 0) {
    return <p className={cn('px-1 py-6 text-center text-sm text-muted-foreground', className)}>{emptyLabel}</p>
  }

  return (
    <div className={cn('divide-y divide-line', className)}>
      {results.map((result) => {
        const favoriteId = result.food?.id ?? null
        const isFavorite = favoriteId ? favoriteFoodIds?.has(favoriteId) : false
        const displayName = formatFoodDisplayName(result.name, result.source)

        return (
          <div key={result.id} className="flex items-center gap-3 py-3">
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => onSelect(result)}
              title={displayName.fullName}
            >
              <div className="flex min-w-0 items-center gap-1.5 font-semibold text-foreground">
                <span className="truncate">
                  {displayName.title}
                  {displayName.title !== displayName.fullName ? (
                    <span className="sr-only"> — {displayName.fullName}</span>
                  ) : null}
                </span>
                {displayName.cookingState ? (
                  <FoodCookingStatePill state={displayName.cookingState} />
                ) : null}
                {result.usageBadge === 'recent' ? (
                  <Clock
                    className="size-3.5 shrink-0 text-brand-accent"
                    aria-label="Aliment récent"
                  />
                ) : null}
                {result.usageBadge === 'frequent' ? (
                  <History
                    className="size-3.5 shrink-0 text-soft-primary-fg"
                    aria-label="Aliment fréquent"
                  />
                ) : null}
                {result.source === 'ciqual' ? (
                  <Leaf
                    className="size-3.5 shrink-0 fill-soft-primary-fg text-soft-primary-fg"
                    aria-label="Aliment CIQUAL"
                  />
                ) : null}
              </div>
              {displayName.qualifiers ? (
                <div
                  className="line-clamp-1 text-xs text-text2"
                  aria-hidden
                  data-testid="food-search-qualifiers"
                >
                  {displayName.qualifiers}
                </div>
              ) : null}
              <div className="text-xs text-muted-foreground">
                {[result.brand, formatPortionLine(result)].filter(Boolean).join(' · ')}
              </div>
              {result.source === 'community' ? (
                <div
                  className="text-[11px] text-text2"
                  data-testid="food-search-community-badge"
                >
                  {COMMUNITY_FOOD_LABEL}
                </div>
              ) : null}
              {result.source === 'rcoach' ? (
                <div className="text-[11px] text-text2" data-testid="food-search-rcoach-badge">
                  {RCOACH_FOOD_LABEL}
                </div>
              ) : null}
              <FoodInsightPills
                food={foodSearchResultInsightSource(result)}
                max={2}
                className="mt-1.5"
              />
            </button>
            {onToggleFavorite && favoriteId ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                // Zone tactile 44 px (pseudo-élément) sans grossir l'icône visible de 32 px.
                className="relative size-8 shrink-0 before:absolute before:-inset-1.5 before:rounded-full before:content-['']"
                aria-label={isFavorite ? `Retirer ${displayName.title} des favoris` : `Ajouter ${displayName.title} aux favoris`}
                aria-pressed={Boolean(isFavorite)}
                data-testid="food-search-favorite"
                onClick={() => onToggleFavorite(result)}
              >
                <Star className={cn('size-4', isFavorite && 'fill-brand-accent text-brand-accent')} />
              </Button>
            ) : null}
            {onQuickAdd ? (
              <QuickAddButton
                result={result}
                quickAddState={quickAddState}
                onQuickAdd={onQuickAdd}
              />
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

export function FoodQuickActions({
  date,
  mealType,
  onScan,
  onDescribe,
  onPhoto,
}: {
  date: string
  mealType: MealType
  onScan?: () => void
  /** Saisie assistée IA (texte libre). */
  onDescribe?: () => void
  /** Saisie assistée IA (photo du repas). */
  onPhoto?: () => void
}) {
  const tonalClass = 'min-h-12 flex-1 rounded-3xl px-4 text-sm font-semibold'

  return (
    <div className="space-y-3">
    <div className="flex gap-3">
      <Button type="button" variant="tonal" className={tonalClass} onClick={onScan}>
        <Barcode className="size-[18px]" strokeWidth={1.75} />
        Scanner
      </Button>
      <Button variant="tonal" className={tonalClass} asChild>
        <Link to="/app/diet/foods/new" search={{ date, mealType }}>
          <Plus className="size-[18px]" strokeWidth={1.75} />
          Créer un aliment
        </Link>
      </Button>
    </div>
    {onDescribe || onPhoto ? (
      <div className="flex gap-3">
        {onDescribe ? (
          <Button type="button" variant="tonal" className={tonalClass} onClick={onDescribe} data-testid="ai-meal-open">
            <Sparkles className="size-[18px]" strokeWidth={1.75} />
            Décrire mon repas
          </Button>
        ) : null}
        {onPhoto ? (
          <Button
            type="button"
            variant="tonal"
            className={tonalClass}
            onClick={onPhoto}
            data-testid="ai-meal-photo-open"
          >
            <Camera className="size-[18px]" strokeWidth={1.75} />
            Photo du repas
          </Button>
        ) : null}
      </div>
    ) : null}
    </div>
  )
}
