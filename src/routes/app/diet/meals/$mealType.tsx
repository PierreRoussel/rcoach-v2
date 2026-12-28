import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Coffee, Copy, Plus, Sparkles, Undo2, UtensilsCrossed } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

import { MacroProgressBars } from '@/components/nutrition/MacroProgressBars'
import { MealEntryDetailDrawer } from '@/components/nutrition/MealEntryDetailDrawer'
import { MealEntryRow } from '@/components/nutrition/MealEntryRow'
import { PortionPickerSheet } from '@/components/nutrition/PortionPickerSheet'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SwipeToDeleteRow } from '@/components/ui/SwipeToDeleteRow'
import { Toaster } from '@/components/ui/sonner'
import { TipCard } from '@/design-system'
import { useDismissibleTip } from '@/hooks/useDismissibleTip'
import { useMealLogMutations } from '@/hooks/useMealLogMutations'
import { useDietMealBackNavigation } from '@/hooks/useDietMealBackNavigation'
import { useNutritionDay } from '@/hooks/useNutritionDay'
import { useNutritionSettings } from '@/hooks/useNutritionSettings'
import { addDays, formatFrenchDateLabel, toDateKey } from '@/lib/nutrition/dates'
import {
  getMealEntryName,
  isQuickMealEntry,
  mealEntryToPortionInput,
} from '@/lib/nutrition/meal-entry-display'
import {
  formatMealCopySummary,
  formatMealCopyToast,
  summarizeMealCopy,
} from '@/lib/nutrition/meal-copy'
import { formatCalories, type PortionInput } from '@/lib/nutrition/nutrient-math'
import { MEAL_LABELS, type MealLogEntry, type MealType } from '@/lib/nutrition/types'
import { APP_BOTTOM_NAV_OFFSET } from '@/lib/workout/fab-layout'
import { describeActionError } from '@/lib/ui/query-error'

const mealSearchSchema = z.object({
  date: z.string().optional(),
})

const mealParamsSchema = z.object({
  mealType: z.enum(['breakfast', 'lunch', 'snack', 'dinner']),
})

/** Toaster dédié (bas d'écran, au-dessus de la barre d'actions) — le Toaster global reste en haut. */
const MEAL_TOASTER_ID = 'meal-detail'

const MEAL_TOAST_BOTTOM_OFFSET =
  'calc(84px + 5rem + 0.75rem + env(safe-area-inset-bottom))'

export const Route = createFileRoute('/app/diet/meals/$mealType')({
  validateSearch: mealSearchSchema,
  params: {
    parse: (params) => mealParamsSchema.parse(params),
  },
  component: MealDetailPage,
})

function MealDetailPage() {
  const { mealType } = Route.useParams()
  const search = Route.useSearch()
  const date = search.date ?? toDateKey(new Date())
  const dateLabel = formatFrenchDateLabel(date)
  const { data: settings } = useNutritionSettings()
  const { data: daySummary } = useNutritionDay(date, settings)
  const previousDate = addDays(date, -1)
  const { data: previousDaySummary } = useNutritionDay(previousDate, settings)
  const { updateEntry, deleteEntry, restoreEntry, copyEntries } = useMealLogMutations()
  const swipeTip = useDismissibleTip('meal-swipe-delete')
  const [editingEntry, setEditingEntry] = useState<MealLogEntry | null>(null)
  const [detailEntry, setDetailEntry] = useState<MealLogEntry | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useDietMealBackNavigation(date)

  const meal = daySummary?.meals.find((item) => item.mealType === mealType)
  const entries = meal?.entries ?? []
  const previousMealEntries =
    previousDaySummary?.meals.find((item) => item.mealType === mealType)?.entries ?? []
  const canCopyPreviousMeal = Boolean(meal) && entries.length === 0 && previousMealEntries.length > 0
  const copyPreviousLabel =
    formatFrenchDateLabel(previousDate) === 'Hier'
      ? "Copier le repas d'hier"
      : 'Copier le repas de la veille'
  const consumedCalories = meal?.totals.calories ?? 0
  const targetCalories = meal?.targetCalories ?? 0
  const roundedConsumed = Math.round(consumedCalories)
  const calorieProgress =
    targetCalories > 0 ? Math.min((consumedCalories / targetCalories) * 100, 100) : 0
  const dailyCalorieTarget = daySummary?.targets.calories ?? 0
  const mealCalorieShare =
    dailyCalorieTarget > 0 && targetCalories > 0 ? targetCalories / dailyCalorieTarget : 0
  const mealMacroTargets = {
    carbs: (daySummary?.targets.carbsG ?? 0) * mealCalorieShare,
    protein: (daySummary?.targets.proteinG ?? 0) * mealCalorieShare,
    fat: (daySummary?.targets.fatG ?? 0) * mealCalorieShare,
  }

  async function handleCopyPreviousMeal() {
    setActionError(null)

    try {
      const result = await copyEntries.mutateAsync({
        entries: previousMealEntries,
        loggedDate: date,
        mealType,
      })

      if (result.offline) {
        toast(formatMealCopyToast(result.entries.length), {
          toasterId: MEAL_TOASTER_ID,
          description: 'Enregistré localement. Synchronisation à la reconnexion.',
        })
        return
      }

      toast(formatMealCopyToast(result.entries.length), {
        toasterId: MEAL_TOASTER_ID,
        duration: 5000,
        closeButton: false,
        action: {
          label: (
            <span className="inline-flex items-center gap-1.5">
              <Undo2 className="size-3.5" aria-hidden />
              Annuler
            </span>
          ),
          onClick: () => {
            void (async () => {
              for (const copied of result.entries) {
                await deleteEntry.mutateAsync({ id: copied.id, loggedDate: date })
              }
            })().catch((error: unknown) => {
              setActionError(describeActionError(error, "Impossible d'annuler la copie."))
            })
          },
        },
      })
    } catch (error) {
      setActionError(describeActionError(error, 'Impossible de copier ce repas.'))
    }
  }

  function handleUpdatePortion(portion: PortionInput) {
    if (!editingEntry?.food) {
      return
    }

    setActionError(null)
    void updateEntry
      .mutateAsync({
        id: editingEntry.id,
        loggedDate: date,
        mealType,
        food: editingEntry.food,
        portion,
      })
      .then((result) => {
        setEditingEntry(null)
        toast('Quantité modifiée', {
          toasterId: MEAL_TOASTER_ID,
          description: result.offline
            ? 'Enregistré localement. Synchronisation à la reconnexion.'
            : undefined,
        })
      })
      .catch((error: unknown) => {
        setEditingEntry(null)
        setActionError(describeActionError(error, 'Impossible de modifier la quantité.'))
      })
  }

  async function handleDeleteEntry(entry: MealLogEntry) {
    setActionError(null)

    try {
      await deleteEntry.mutateAsync({ id: entry.id, loggedDate: date })

      toast('Aliment supprimé', {
        toasterId: MEAL_TOASTER_ID,
        duration: 5000,
        closeButton: false,
        action: {
          label: (
            <span className="inline-flex items-center gap-1.5">
              <Undo2 className="size-3.5" aria-hidden />
              Annuler
            </span>
          ),
          onClick: () => {
            void restoreEntry.mutateAsync({ entry }).catch((error: unknown) => {
              setActionError(describeActionError(error, 'Impossible de restaurer cet aliment.'))
            })
          },
        },
      })
    } catch (error) {
      setActionError(
        describeActionError(error, 'Impossible de supprimer cet aliment.'),
      )
    }
  }

  return (
    <div className="relative flex flex-col gap-4 pb-52">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/app/diet" search={{ date }} replace aria-label="Retour à la diète">
            <ArrowLeft className="size-5" strokeWidth={1.75} />
          </Link>
        </Button>

        <div
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface2 text-brand-accent"
          aria-hidden
        >
          {mealType === 'breakfast' ? (
            <Coffee className="size-6" strokeWidth={1.75} />
          ) : (
            <UtensilsCrossed className="size-6" strokeWidth={1.75} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold tracking-[0.12em] text-brand-accent">
            REPAS DU JOUR
          </div>
          <h1 className="mt-0.5 mb-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
            {MEAL_LABELS[mealType as MealType]}
          </h1>
          <div className="text-sm text-text2">{dateLabel}</div>
        </div>
      </div>

      <Card className="gap-4 p-5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-sm text-text2">
            <span className="text-xl font-bold text-foreground tabular-nums">
              {formatCalories(roundedConsumed)}
            </span>
            {' sur '}
            <span className="font-bold text-foreground tabular-nums">
              {formatCalories(targetCalories)}
            </span>{' '}
            kcal
          </div>
          <div className="text-[13px] text-text2 tabular-nums">
            {Math.round(calorieProgress)} %
          </div>
        </div>

        <div
          role="progressbar"
          aria-label="Calories du repas"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(calorieProgress)}
          className="h-2 overflow-hidden rounded bg-surface2"
        >
          {calorieProgress > 0 ? (
            <div
              className="h-2 rounded bg-sage"
              style={{ width: `${calorieProgress}%` }}
            />
          ) : null}
        </div>

        <MacroProgressBars
          carbs={{
            current: meal?.totals.carbsG ?? 0,
            target: mealMacroTargets.carbs,
          }}
          protein={{
            current: meal?.totals.proteinG ?? 0,
            target: mealMacroTargets.protein,
          }}
          fat={{
            current: meal?.totals.fatG ?? 0,
            target: mealMacroTargets.fat,
          }}
        />
      </Card>

      {entries.length > 0 && swipeTip.visible ? (
        <TipCard onDismiss={swipeTip.dismiss} data-testid="tip-meal-swipe">
          Astuce : faites glisser un aliment vers la gauche pour le supprimer.
        </TipCard>
      ) : null}

      <Card className={entries.length === 0 ? 'gap-2 px-5 py-8' : 'gap-0 p-0'}>
        {actionError ? (
          <p
            role="alert"
            className="mx-5 mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {actionError}
          </p>
        ) : null}

        {entries.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-surface2 text-text2">
              <UtensilsCrossed className="size-6" strokeWidth={1.75} aria-hidden />
            </div>
            <h2 className="mt-2 text-base font-bold">Aucun aliment</h2>
            <p className="text-sm leading-[1.45] text-text2">
              Ajoutez votre premier aliment à ce repas.
            </p>
            {canCopyPreviousMeal ? (
              <div className="mt-3 flex w-full flex-col items-center gap-1.5">
                <Button
                  type="button"
                  variant="tonal"
                  className="min-h-12 w-full rounded-3xl text-sm font-semibold"
                  disabled={copyEntries.isPending}
                  onClick={() => void handleCopyPreviousMeal()}
                  data-testid="meal-copy-previous"
                >
                  <Copy className="size-[18px]" strokeWidth={1.75} aria-hidden />
                  {copyEntries.isPending ? 'Copie en cours…' : copyPreviousLabel}
                </Button>
                <p className="text-[13px] text-text2 tabular-nums">
                  {formatMealCopySummary(summarizeMealCopy(previousMealEntries))}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <CardContent className="space-y-0 p-0">
            <div className="divide-y divide-line px-5">
              {entries.map((entry) => (
                <SwipeToDeleteRow
                  key={entry.id}
                  disabled={deleteEntry.isPending}
                  onDelete={() => handleDeleteEntry(entry)}
                >
                  <MealEntryRow
                    name={getMealEntryName(entry)}
                    brand={
                      isQuickMealEntry(entry) ? 'Ajout rapide' : entry.food?.brand ?? null
                    }
                    calories={Number(entry.calories)}
                    quantityG={entry.quantity_g}
                    servings={entry.servings}
                    servingLabel={entry.food?.serving_label ?? '100 g'}
                    food={entry.food}
                    onSelect={() => setDetailEntry(entry)}
                    onEdit={
                      isQuickMealEntry(entry) || !entry.food
                        ? undefined
                        : () => setEditingEntry(entry)
                    }
                    onDelete={() => void handleDeleteEntry(entry)}
                  />
                </SwipeToDeleteRow>
              ))}
            </div>
          </CardContent>
        )}
      </Card>

      <div
        className="fixed inset-x-0 z-20 mx-auto max-w-lg px-5"
        style={{ bottom: `calc(${APP_BOTTOM_NAV_OFFSET} + 16px)` }}
      >
        <Button variant="tonal" className="mb-3 min-h-12 w-full rounded-3xl text-sm font-semibold" asChild>
          <Link to="/app/diet/add" search={{ date, mealType, ai: true }} data-testid="meal-ai-entry">
            <Sparkles className="size-[18px]" strokeWidth={1.75} aria-hidden />
            Décrire mon repas
          </Link>
        </Button>
        <Button variant="pill" asChild>
          <Link to="/app/diet/add" search={{ date, mealType }}>
            <Plus className="size-5" strokeWidth={2.25} aria-hidden />
            Ajouter un aliment
          </Link>
        </Button>
      </div>

      <MealEntryDetailDrawer
        open={Boolean(detailEntry)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailEntry(null)
          }
        }}
        entry={detailEntry}
        onEdit={
          detailEntry && detailEntry.food && !isQuickMealEntry(detailEntry)
            ? () => {
                setEditingEntry(detailEntry)
                setDetailEntry(null)
              }
            : undefined
        }
      />

      <PortionPickerSheet
        open={Boolean(editingEntry)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingEntry(null)
          }
        }}
        food={editingEntry?.food ?? null}
        initialPortion={editingEntry ? mealEntryToPortionInput(editingEntry) : null}
        confirmLabel="Enregistrer"
        description="Modifiez la quantité de cet aliment."
        isSubmitting={updateEntry.isPending}
        onConfirm={handleUpdatePortion}
      />

      <Toaster
        id={MEAL_TOASTER_ID}
        className="meal-detail-toaster"
        position="bottom-center"
        closeButton={false}
        offset={{ bottom: MEAL_TOAST_BOTTOM_OFFSET }}
        mobileOffset={{ bottom: MEAL_TOAST_BOTTOM_OFFSET }}
        toastOptions={{
          closeButton: false,
          classNames: {
            toast:
              'ml-3.5 mr-2 w-[calc(100%-1.375rem)] !rounded-3xl border border-line-strong bg-surface2 !shadow-none',
          },
        }}
      />
    </div>
  )
}
