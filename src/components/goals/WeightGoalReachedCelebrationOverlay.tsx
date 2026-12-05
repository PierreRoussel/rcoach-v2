import { useCallback, useEffect, useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import { CircleCheckBig, Sparkles, Trophy } from 'lucide-react'

import { WeightGoalJourneyMiniChart } from '@/components/goals/WeightGoalJourneyMiniChart'
import { Button } from '@/components/ui/button'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from '@/components/ui/carousel'
import type { WeightEntry } from '@/lib/graphql/operations'
import {
  computeAverageWeeklyChangeGrams,
  computeJourneyDurationDays,
  markWeightGoalReachedCelebrationSeen,
} from '@/lib/goals/weight-goal-celebration'
import {
  formatWeightKg,
  progressKgSinceStart,
  shouldSuggestCalorieUpdate,
  suggestCalorieTarget,
  type WeightGoal,
} from '@/lib/goals/weight-goal'
import type { NutritionSettings } from '@/lib/nutrition/types'
import type { StoredUserMeasurements } from '@/lib/measurements/types'
import { cn } from '@/lib/utils'

type WeightGoalReachedCelebrationOverlayProps = {
  open: boolean
  goal: WeightGoal
  entries: WeightEntry[]
  nutritionSettings: NutritionSettings | null | undefined
  userMeasurements?: StoredUserMeasurements | null
  userId: string
  isPreview?: boolean
  onClose: () => void
  onSwitchToMaintain: (options: {
    applyCalorieSuggestion: boolean
    suggestedCalories: number | null
  }) => Promise<void>
}

const STEP_COUNT = 3

function formatDurationFromDays(days: number) {
  if (days < 14) {
    return `${days} jour${days > 1 ? 's' : ''}`
  }

  const weekCount = Math.max(1, Math.round(days / 7))
  return `${weekCount} semaine${weekCount > 1 ? 's' : ''}`
}

export function WeightGoalReachedCelebrationOverlay({
  open,
  goal,
  entries,
  nutritionSettings,
  userMeasurements,
  userId,
  isPreview = false,
  onClose,
  onSwitchToMaintain,
}: WeightGoalReachedCelebrationOverlayProps) {
  const [api, setApi] = useState<CarouselApi>()
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [isSaving, setIsSaving] = useState(false)

  const progressKg = progressKgSinceStart(goal)
  const avgGramsPerWeek = computeAverageWeeklyChangeGrams(goal)
  const durationDays = computeJourneyDurationDays(goal)

  const calorieSuggestion = useMemo(() => {
    if (!nutritionSettings) {
      return null
    }

    return suggestCalorieTarget(
      nutritionSettings,
      'maintain',
      goal.current_weight_kg,
      userMeasurements,
    )
  }, [nutritionSettings, userMeasurements, goal.current_weight_kg])

  const showCalorieSuggestion =
    calorieSuggestion != null &&
    shouldSuggestCalorieUpdate(calorieSuggestion)

  const congratsCopy =
    goal.goal_type === 'lose'
      ? {
          title: 'Objectif atteint !',
          subtitle: 'Bravo pour votre perte de poids',
          description: `Vous avez atteint votre cible de ${formatWeightKg(goal.target_weight_kg)}. Félicitations pour cette étape !`,
        }
      : {
          title: 'Objectif atteint !',
          subtitle: 'Bravo pour votre prise de masse',
          description: `Vous avez atteint votre cible de ${formatWeightKg(goal.target_weight_kg)}. Félicitations pour cette étape !`,
        }

  const changeLabel =
    goal.goal_type === 'lose'
      ? `−${formatWeightKg(progressKg)}`
      : `+${formatWeightKg(progressKg)}`

  useEffect(() => {
    if (!api) {
      return
    }

    const onSelect = () => {
      setSelectedIndex(api.selectedScrollSnap())
    }

    onSelect()
    api.on('select', onSelect)

    return () => {
      api.off('select', onSelect)
    }
  }, [api])

  useEffect(() => {
    if (!open) {
      setSelectedIndex(0)
      api?.scrollTo(0)
    }
  }, [api, open])

  const dismiss = useCallback(() => {
    if (!isPreview) {
      markWeightGoalReachedCelebrationSeen(userId, goal)
    }
    onClose()
  }, [goal, isPreview, onClose, userId])

  const handleSwitchToMaintain = useCallback(async () => {
    setIsSaving(true)

    try {
      await onSwitchToMaintain({
        applyCalorieSuggestion: showCalorieSuggestion,
        suggestedCalories: calorieSuggestion?.suggestedCalories ?? null,
      })

      if (!isPreview) {
        markWeightGoalReachedCelebrationSeen(userId, goal)
      }
      onClose()
    } finally {
      setIsSaving(false)
    }
  }, [
    calorieSuggestion?.suggestedCalories,
    goal,
    isPreview,
    onClose,
    onSwitchToMaintain,
    showCalorieSuggestion,
    userId,
  ])

  useEffect(() => {
    if (!open) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && selectedIndex === STEP_COUNT - 1) {
        dismiss()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [dismiss, open, selectedIndex])

  if (!open) {
    return null
  }

  const isLastStep = selectedIndex === STEP_COUNT - 1

  return (
    <div
      className={cn(
        'fixed inset-0 z-[70] flex flex-col bg-bg',
        'animate-workout-celebration-enter',
      )}
      role="dialog"
      aria-modal="true"
      aria-label={congratsCopy.title}
    >
      <div className="relative flex min-h-0 flex-1 flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <Carousel
          setApi={setApi}
          opts={{ align: 'start', loop: false }}
          className="flex min-h-0 w-full flex-1 flex-col justify-center"
        >
          <CarouselContent className="ml-0 h-full items-stretch">
            <CarouselItem className="flex basis-full flex-col justify-center pl-0">
              <div className="mx-auto flex w-full max-w-sm flex-col items-center text-center">
                <div className="relative mb-8 flex size-36 items-center justify-center animate-workout-celebration-pop">
                  <span className="absolute inset-0 animate-workout-celebration-ring rounded-full bg-surface" />
                  <div className="relative flex size-24 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--sage)_10%,var(--surface))] animate-workout-celebration-float">
                    <Trophy className="size-11 text-sage" aria-hidden />
                  </div>
                  <Sparkles
                    className="absolute -right-1 top-2 size-5 text-sage animate-workout-celebration-spark"
                    aria-hidden
                  />
                  <CircleCheckBig
                    className="absolute -left-2 bottom-3 size-5 text-sage animate-workout-celebration-spark-delay"
                    aria-hidden
                  />
                </div>

                <div className="animate-workout-celebration-pop-delay space-y-2">
                  <p className="font-display text-2xl font-black text-sage">
                    {congratsCopy.title}
                  </p>
                  <p className="font-display text-lg font-bold text-foreground">
                    {congratsCopy.subtitle}
                  </p>
                </div>

                <p className="mt-5 max-w-xs animate-workout-celebration-pop-delay text-sm leading-relaxed text-text2">
                  {congratsCopy.description}
                </p>
              </div>
            </CarouselItem>

            <CarouselItem className="flex basis-full flex-col justify-center pl-0">
              <div className="mx-auto w-full max-w-sm space-y-5">
                <div className="text-center">
                  <p className="font-display text-xl font-black text-sage">
                    Votre parcours
                  </p>
                  <p className="mt-1 text-sm text-text2">
                    Depuis le{' '}
                    {format(parseISO(goal.created_at), 'd MMMM yyyy', { locale: fr })}
                  </p>
                </div>

                <div className="rounded-[20px] bg-surface p-4">
                  <WeightGoalJourneyMiniChart goal={goal} entries={entries} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-surface px-2 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text3">
                      Total
                    </p>
                    <p className="mt-1 font-display text-sm font-black text-sage">
                      {changeLabel}
                    </p>
                  </div>
                  <div className="rounded-xl bg-surface px-2 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text3">
                      Moyenne
                    </p>
                    <p className="mt-1 font-display text-sm font-black text-sage">
                      {avgGramsPerWeek} g/sem.
                    </p>
                  </div>
                  <div className="rounded-xl bg-surface px-2 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text3">
                      Durée
                    </p>
                    <p className="mt-1 font-display text-sm font-black text-sage">
                      {formatDurationFromDays(durationDays)}
                    </p>
                  </div>
                </div>
              </div>
            </CarouselItem>

            <CarouselItem className="flex basis-full flex-col justify-center pl-0">
              <div className="mx-auto w-full max-w-sm space-y-5 text-center">
                <div>
                  <p className="font-display text-xl font-black text-sage">
                    Passer en maintien ?
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-text2">
                    Vous avez atteint votre objectif. Passez en mode conservation pour
                    stabiliser votre poids
                    {showCalorieSuggestion ? ' et ajuster vos calories' : ''}.
                  </p>
                </div>

                {calorieSuggestion && showCalorieSuggestion ? (
                  <div className="rounded-[20px] bg-surface p-5 text-left text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-text3">Calories actuelles</span>
                      <span className="font-semibold text-foreground">
                        {calorieSuggestion.currentCalories} kcal/j
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <span className="text-text3">Suggestion maintien</span>
                      <span className="font-semibold text-sage">
                        {calorieSuggestion.suggestedCalories} kcal/j
                        <span className="ml-1 text-xs font-normal text-text3">
                          (
                          {calorieSuggestion.delta > 0
                            ? `+${calorieSuggestion.delta}`
                            : calorieSuggestion.delta}
                          )
                        </span>
                      </span>
                    </div>
                  </div>
                ) : calorieSuggestion ? (
                  <p className="text-sm text-text3">
                    Vos calories actuelles ({calorieSuggestion.currentCalories} kcal/j)
                    conviennent déjà au maintien — aucun ajustement nécessaire.
                  </p>
                ) : (
                  <p className="text-sm text-text3">
                    Complétez vos données nutrition pour obtenir une suggestion
                    calorique.
                  </p>
                )}

                <div className="flex flex-col gap-2 pt-2">
                  <Button
                    type="button"
                    variant="pill"
                    disabled={isSaving}
                    onClick={() => void handleSwitchToMaintain()}
                  >
                    Passer en maintien
                  </Button>
                  <Button
                    type="button"
                    variant="tonal"
                    disabled={isSaving}
                    onClick={dismiss}
                  >
                    Plus tard
                  </Button>
                </div>
              </div>
            </CarouselItem>
          </CarouselContent>

          {!isLastStep ? (
            <>
              <CarouselPrevious className="left-2 border-0 bg-surface2 text-sage" />
              <CarouselNext className="right-2 border-0 bg-surface2 text-sage" />
            </>
          ) : null}
        </Carousel>

        <div className="relative z-10 mt-6 flex flex-col items-center gap-4">
          <div className="flex items-center justify-center gap-2">
            {Array.from({ length: STEP_COUNT }).map((_, index) => (
              <button
                key={index}
                type="button"
                className={cn(
                  'h-2 rounded-full transition-all duration-300',
                  index === selectedIndex
                    ? 'w-6 bg-accent-ui'
                    : 'w-2 bg-surface2',
                )}
                aria-label={`Étape ${index + 1}`}
                onClick={() => api?.scrollTo(index)}
              />
            ))}
          </div>

          {!isLastStep ? (
            <Button
              type="button"
              variant="tonal"
              className="px-10"
              onClick={() => api?.scrollNext()}
            >
              Suivant
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
