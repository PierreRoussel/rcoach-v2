import { useCallback, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Link } from '@tanstack/react-router'
import { Sparkles, Target, TrendingDown, TrendingUp } from 'lucide-react'

import { WeightGoalProjectionMiniChart } from '@/components/goals/WeightGoalProjectionMiniChart'
import { Button } from '@/components/ui/button'
import { EstimateNotice } from '@/design-system'
import { useOverlayFocus } from '@/hooks/useOverlayFocus'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from '@/components/ui/carousel'
import {
  buildWeightGoalProjectionChartData,
  getWeightGoalSetupCelebrationCopy,
  resolveSetupCelebrationProjection,
  type WeightGoalSetupCelebrationPayload,
} from '@/lib/goals/weight-goal-setup-celebration'
import { formatWeightKg } from '@/lib/goals/weight-goal'
import type { NutritionSettings } from '@/lib/nutrition/types'
import type { StoredUserMeasurements } from '@/lib/measurements/types'
import { cn } from '@/lib/utils'

type WeightGoalSetupCelebrationOverlayProps = {
  open: boolean
  payload: WeightGoalSetupCelebrationPayload
  nutritionSettings: NutritionSettings | null | undefined
  userMeasurements?: StoredUserMeasurements | null
  isPreview?: boolean
  onClose: () => void
}

const STEP_COUNT = 4

function formatWeeklyRate(weeklyRateKg: number) {
  if (weeklyRateKg < 0.1) {
    return `${Math.round(weeklyRateKg * 1000)} g/semaine`
  }

  return `${weeklyRateKg.toFixed(1).replace('.', ',')} kg/semaine`
}

export function WeightGoalSetupCelebrationOverlay({
  open,
  payload,
  nutritionSettings,
  userMeasurements,
  isPreview = false,
  onClose,
}: WeightGoalSetupCelebrationOverlayProps) {
  const [api, setApi] = useState<CarouselApi>()
  const [selectedIndex, setSelectedIndex] = useState(0)

  const goal = payload.goal
  const goalType = goal.goal_type === 'gain' ? 'gain' : 'lose'
  const copy = getWeightGoalSetupCelebrationCopy(goalType)

  const { nutritionProjection, chartProjection } = useMemo(
    () =>
      resolveSetupCelebrationProjection(
        { ...payload, userMeasurements: userMeasurements ?? payload.userMeasurements },
        nutritionSettings,
      ),
    [nutritionSettings, payload, userMeasurements],
  )

  const chartPoints = useMemo(
    () => buildWeightGoalProjectionChartData(goal, chartProjection),
    [chartProjection, goal],
  )

  const dailyEnergyDelta = Math.abs(nutritionProjection?.dailyDeficitKcal ?? 0)
  const hasProjectedDate =
    nutritionProjection?.projectedDate != null && !nutritionProjection.isReached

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
    onClose()
  }, [onClose])

  // Échap ne ferme qu'à la dernière étape du carrousel.
  const overlayRef = useOverlayFocus<HTMLDivElement>(open, {
    onEscape: selectedIndex === STEP_COUNT - 1 ? dismiss : undefined,
  })

  if (!open) {
    return null
  }

  const isLastStep = selectedIndex === STEP_COUNT - 1
  const TrendIcon = goalType === 'lose' ? TrendingDown : TrendingUp

  return (
    <div
      className={cn(
        'fixed inset-0 z-[70] flex flex-col',
        copy.backgroundClass,
        'animate-workout-celebration-enter',
      )}
      ref={overlayRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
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
                  <div className="relative flex size-24 items-center justify-center rounded-full bg-surface2 animate-workout-celebration-float">
                    <TrendIcon className={cn('size-10', copy.accentTextClass)} aria-hidden />
                    <Target
                      className={cn('absolute -bottom-1 -right-1 size-5', copy.accentTextClass)}
                      aria-hidden
                    />
                  </div>
                  <Sparkles
                    className={cn(
                      'absolute -right-1 top-2 size-5 animate-workout-celebration-spark',
                      copy.accentTextClass,
                      'opacity-80',
                    )}
                    aria-hidden
                  />
                </div>

                <div className="animate-workout-celebration-pop-delay space-y-2">
                  <p className={cn('font-display text-2xl font-black', copy.accentTextClass)}>
                    {copy.title}
                  </p>
                  <p className="font-display text-lg font-bold text-foreground">
                    {copy.subtitle}
                  </p>
                </div>

                <p className="mt-5 max-w-xs animate-workout-celebration-pop-delay text-sm leading-relaxed text-text2">
                  {copy.description}
                </p>

                <div
                  className={cn(
                    'mt-6 rounded-[20px] bg-surface px-5 py-4',
                  )}
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
                    Votre objectif
                  </p>
                  <p className="mt-2 font-display text-xl font-black text-foreground">
                    {formatWeightKg(goal.current_weight_kg)}
                    <span className="mx-2 text-base font-semibold text-text3">→</span>
                    {formatWeightKg(goal.target_weight_kg)}
                  </p>
                </div>
              </div>
            </CarouselItem>

            <CarouselItem className="flex basis-full flex-col justify-center pl-0">
              <div className="mx-auto w-full max-w-sm space-y-5">
                <div className="text-center">
                  <p className={cn('font-display text-xl font-black', copy.accentTextClass)}>
                    {copy.trajectoryTitle}
                  </p>
                  {hasProjectedDate ? (
                    <p className="mt-1 text-sm text-text2">
                      Objectif visé le{' '}
                      {format(nutritionProjection!.projectedDate!, 'd MMMM yyyy', {
                        locale: fr,
                      })}
                    </p>
                  ) : chartProjection ? (
                    <p className="mt-1 text-sm text-text2">
                      Rythme indicatif : {formatWeeklyRate(chartProjection.weeklyRateKg)}
                      {chartProjection.isEstimate ? ' (estimation)' : ''}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-text2">
                      Ajustez vos calories pour estimer une date.
                    </p>
                  )}
                </div>

                <div
                  className={cn(
                    'rounded-[20px] bg-surface p-4',
                  )}
                >
                  <WeightGoalProjectionMiniChart
                    goal={goal}
                    points={chartPoints}
                    goalType={goalType}
                  />
                </div>
                <EstimateNotice className="text-center" />
              </div>
            </CarouselItem>

            <CarouselItem className="flex basis-full flex-col justify-center pl-0">
              <div className="mx-auto w-full max-w-sm space-y-5 text-center">
                <div>
                  <p className={cn('font-display text-xl font-black', copy.accentTextClass)}>
                    {copy.nutritionTitle}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-text2">
                    Vos repères caloriques pour atteindre{' '}
                    {formatWeightKg(goal.target_weight_kg)}.
                  </p>
                </div>

                <div
                  className={cn(
                    'rounded-[20px] bg-surface p-5 text-left text-sm',
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-text3">TDEE estimé</span>
                    <span className="font-semibold text-foreground">
                      {Math.round(payload.tdee)} kcal/j
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-text3">Objectif journalier</span>
                    <span className="font-semibold text-foreground">
                      {payload.dailyCalorieTarget} kcal/j
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-text3">{copy.energyLabel}</span>
                    <span className={cn('font-semibold', copy.accentTextClass)}>
                      {dailyEnergyDelta > 0 ? `${dailyEnergyDelta} kcal` : '—'}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-text3">Poids visé</span>
                    <span className="font-semibold text-foreground">
                      {formatWeightKg(goal.target_weight_kg)}
                    </span>
                  </div>
                </div>
              </div>
            </CarouselItem>

            <CarouselItem className="flex basis-full flex-col justify-center pl-0">
              <div className="mx-auto w-full max-w-sm space-y-5 text-center">
                <div>
                  <p className={cn('font-display text-xl font-black', copy.accentTextClass)}>
                    {copy.actionTitle}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-text2">
                    Trois habitudes simples pour tenir la trajectoire.
                  </p>
                </div>

                <ul className="space-y-3 text-left text-sm text-text2">
                  {copy.rules.map((rule) => (
                    <li
                      key={rule}
                      className={cn(
                        'rounded-xl bg-surface px-4 py-3',
                      )}
                    >
                      {rule}
                    </li>
                  ))}
                </ul>

                <div className="flex flex-col gap-2 pt-2">
                  <Button
                    type="button"
                    variant="pill"
                    asChild
                  >
                    <Link to="/app/planning" onClick={dismiss}>
                      Planifier mes séances
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="tonal"
                    asChild
                  >
                    <Link to="/app/premium" onClick={dismiss}>
                      Avoir plus de conseils
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="tonal"
                    onClick={dismiss}
                  >
                    C&apos;est parti
                  </Button>
                </div>
              </div>
            </CarouselItem>
          </CarouselContent>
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

        {isPreview ? (
          <p className="mt-2 text-center text-xs text-text3">Aperçu développeur</p>
        ) : null}
      </div>
    </div>
  )
}
