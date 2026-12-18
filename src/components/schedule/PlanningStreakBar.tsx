import { Dumbbell, Flame, ListChecks } from 'lucide-react'

import { useNutritionSettings } from '@/hooks/useNutritionSettings'
import { useNutritionStreak } from '@/hooks/useNutritionStreak'
import { useWorkoutWeeklyStreak } from '@/hooks/useWorkouts'
import { shouldShowStreaks } from '@/lib/app/athlete-first-run'
import { cn } from '@/lib/utils'

type PlanningStreakBarProps = {
  className?: string
  activePlanningCount?: number
  onPlanningClick?: () => void
}

export function PlanningStreakBar({
  className,
  activePlanningCount,
  onPlanningClick,
}: PlanningStreakBarProps) {
  const { streak: weeklyStreak } = useWorkoutWeeklyStreak()
  const { data: settings } = useNutritionSettings()
  const dailyTarget = settings?.daily_calorie_target ?? 0
  const {
    streak: nutritionStreak,
    isFrozen,
    isLoading: nutritionStreakLoading,
  } = useNutritionStreak(dailyTarget)
  // Premier lancement : pas de tuiles « 0 semaine / 0 jour » ni de « 0 planification ».
  const showStreaks =
    nutritionStreakLoading || shouldShowStreaks({ workoutStreak: weeklyStreak, nutritionStreak })
  const showPlanningRow = activePlanningCount != null && activePlanningCount > 0 && onPlanningClick

  if (!showStreaks && !showPlanningRow) return null

  return (
    <div className={cn('space-y-3', className)}>
      {showStreaks ? (
        <div className="grid grid-cols-2 gap-3" data-testid="planning-streaks">
          <div className="flex flex-col gap-0.5 rounded-[20px] bg-surface p-4">
            <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-surface2 text-brand-accent">
              <Dumbbell className="size-5" strokeWidth={1.75} aria-hidden />
            </div>
            <div className="text-[28px] leading-[1.1] font-bold tabular-nums text-foreground">
              {weeklyStreak}
            </div>
            <div className="text-sm font-semibold text-foreground">Sport</div>
            <div className="text-[13px] text-text2">Semaines avec séance</div>
          </div>

          {nutritionStreakLoading ? (
            <div className="h-[8.5rem] animate-pulse rounded-[20px] bg-surface2" />
          ) : (
            <div className="flex flex-col gap-0.5 rounded-[20px] bg-surface p-4">
              <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-surface2 text-sage">
                <Flame
                  className={cn('size-5 fill-current', isFrozen && 'text-text2')}
                  strokeWidth={1.75}
                  aria-hidden
                />
              </div>
              <div className="text-[28px] leading-[1.1] font-bold tabular-nums text-foreground">
                {nutritionStreak}
              </div>
              <div className="text-sm font-semibold text-foreground">Diète</div>
              <div className="text-[13px] text-text2">
                {isFrozen ? 'Série gelée — jours objectif validés' : 'Jours objectif validés'}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {showPlanningRow ? (
        <button
          type="button"
          onClick={onPlanningClick}
          className="flex min-h-16 w-full items-center gap-3 rounded-[20px] bg-surface px-4 py-3 text-left transition-transform duration-120 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface2 text-text2">
            <ListChecks className="size-5" strokeWidth={1.75} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold text-foreground">
              Planifications actives
            </span>
            <span className="block text-[13px] text-text2">
              Voir les règles et séances programmées
            </span>
          </span>
          <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-surface2 px-2 text-[13px] font-bold tabular-nums text-foreground">
            {activePlanningCount}
          </span>
        </button>
      ) : null}
    </div>
  )
}
