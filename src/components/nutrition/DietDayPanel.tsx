import { IronIdeasCard } from '@/components/cycle/IronIdeasCard'
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'

import { CalorieRingGauge } from '@/components/nutrition/CalorieRingGauge'
import { MacroProgressBars } from '@/components/nutrition/MacroProgressBars'
import { MealSummaryCard } from '@/components/nutrition/MealSummaryCard'
import { NutritionCalendarDrawer } from '@/components/nutrition/NutritionCalendarDrawer'
import { NutritionStreakBadge } from '@/components/nutrition/NutritionStreakBadge'
import { useNutritionStreakGamificationActions } from '@/components/nutrition/nutrition-streak-gamification-context'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { AnimateIn, Pill, StaggerGroup } from '@/design-system'
import { useNutritionDay } from '@/hooks/useNutritionDay'
import { getMealEntryName } from '@/lib/nutrition/meal-entry-display'
import { toDateKey } from '@/lib/nutrition/dates'
import { getMealTypeForNow } from '@/lib/nutrition/meal-for-time'
import { formatCalories } from '@/lib/nutrition/nutrient-math'
import type { NutritionSettings } from '@/lib/nutrition/types'

type CalorieStatProps = {
  label: string
  value: number
  to?: string
}

function CalorieStat({ label, value, to }: CalorieStatProps) {
  const content = (
    <>
      <div className="text-xs text-text2">{label}</div>
      <div className="text-xl font-bold text-foreground tabular-nums">
        {formatCalories(value)} kcal
      </div>
    </>
  )

  if (to) {
    return (
      <Link
        to={to}
        className="block transition-opacity hover:opacity-80 active:opacity-70"
      >
        {content}
      </Link>
    )
  }

  return <div>{content}</div>
}

type DietDayPanelProps = {
  date: string
  settings: NutritionSettings
  streak: number
  isFrozen?: boolean
  validatedToday?: boolean
  animateEntrance?: boolean
}

export function DietDayPanel({
  date,
  settings,
  streak,
  isFrozen = false,
  validatedToday = false,
  animateEntrance = false,
}: DietDayPanelProps) {
  const { data: daySummary, isLoading } = useNutritionDay(date, settings)
  const { showRecoveryChallenge } = useNutritionStreakGamificationActions()
  const [calendarOpen, setCalendarOpen] = useState(false)

  const previewByMeal = useMemo(() => {
    if (!daySummary) {
      return new Map<string, string | null>()
    }

    return new Map(
      daySummary.meals.map((meal) => [
        meal.mealType,
        meal.entries[0] ? getMealEntryName(meal.entries[0]) : null,
      ]),
    )
  }, [daySummary])

  if (isLoading || !daySummary) {
    const loadingCard = (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Chargement…
        </CardContent>
      </Card>
    )

    return animateEntrance ? <AnimateIn delay={200}>{loadingCard}</AnimateIn> : loadingCard
  }

  const futureDayPill =
    date > toDateKey(new Date()) ? (
      <Pill tone="default" className="w-full justify-center py-2">
        Jour planifié — vous pouvez préparer vos repas à l'avance
      </Pill>
    ) : null

  const hasEntries = daySummary.meals.some((meal) => meal.entries.length > 0)

  const summaryCard = (
    <Card>
      <CardContent className="flex flex-col gap-5 py-5">
        <NutritionStreakBadge
          streak={streak}
          onStreakClick={() => {
            if (isFrozen) {
              showRecoveryChallenge()
              return
            }

            setCalendarOpen(true)
          }}
          onCalendarClick={() => setCalendarOpen(true)}
          isFrozen={isFrozen}
          validatedToday={validatedToday}
        />

        <div className="diet-calorie-hero flex items-center gap-5">
          <CalorieRingGauge
            consumed={daySummary.totals.calories}
            target={daySummary.targets.calories}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-3.5">
            <CalorieStat label="Consommées" value={daySummary.totals.calories} />
            <CalorieStat
              label="Objectif"
              value={daySummary.targets.calories}
              to="/app/goals/"
            />
          </div>
        </div>

        <MacroProgressBars
          carbs={{
            current: daySummary.totals.carbsG,
            target: daySummary.targets.carbsG,
          }}
          protein={{
            current: daySummary.totals.proteinG,
            target: daySummary.targets.proteinG,
          }}
          fat={{
            current: daySummary.totals.fatG,
            target: daySummary.targets.fatG,
          }}
        />
      </CardContent>
    </Card>
  )

  const addMealCta = (
    <div className="flex flex-col gap-2">
      <Button variant="pill" asChild>
        {/* Repas du moment (comme « Premiers pas ») plutôt que toujours le petit déjeuner. */}
        <Link to="/app/diet/add" search={{ date, mealType: getMealTypeForNow() }}>
          <Plus className="size-5" strokeWidth={2.25} aria-hidden />
          Ajouter un repas
        </Link>
      </Button>
      {hasEntries ? null : (
        <p className="text-center text-[13px] text-text2">
          Rien d'ajouté pour l'instant. Votre premier repas lance le suivi.
        </p>
      )}
    </div>
  )

  const mealCards = daySummary.meals.map((meal) => (
    <MealSummaryCard
      key={meal.mealType}
      date={date}
      mealType={meal.mealType}
      consumedCalories={meal.totals.calories}
      targetCalories={meal.targetCalories}
      previewLabel={previewByMeal.get(meal.mealType) ?? null}
    />
  ))

  const mealList = (
    <div className="flex flex-col gap-3 pt-1" data-slot="diet-meal-list">
      {mealCards}
    </div>
  )

  const ironCard = <IronIdeasCard date={date} />

  const panelContent = animateEntrance ? (
    <StaggerGroup baseDelay={200} staggerMs={70} className="flex flex-col gap-3">
      {futureDayPill}
      {summaryCard}
      {addMealCta}
      {ironCard}
      {mealList}
    </StaggerGroup>
  ) : (
    <div className="flex flex-col gap-3">
      {futureDayPill}
      {summaryCard}
      {addMealCta}
      {ironCard}
      {mealList}
    </div>
  )

  return (
    <>
      {panelContent}

      <NutritionCalendarDrawer
        open={calendarOpen}
        onOpenChange={setCalendarOpen}
        dailyTarget={daySummary.targets.calories}
        streak={streak}
        isFrozen={isFrozen}
        activeDate={date}
      />
    </>
  )
}
