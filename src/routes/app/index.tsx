import { createFileRoute, Link } from '@tanstack/react-router'
import { CalendarDays, Plus, Settings2, Target } from 'lucide-react'
import { addDays } from 'date-fns'
import { useMemo } from 'react'

import { HomePageHeader } from '@/components/app/HomePageHeader'
import { CoachInvitationsBanner } from '@/components/app/CoachInvitationsBanner'
import { CoachSharingRequestBanner } from '@/components/app/CoachSharingRequestBanner'
import { HomeClassCards } from '@/components/group-class/HomeClassCards'
import { CycleDiscoveryCard } from '@/components/cycle/CycleDiscoveryCard'
import { HomeFirstStepsCard } from '@/components/app/HomeFirstStepsCard'
import { HomeSessionHero } from '@/components/app/HomeSessionHero'
import { HomeWeekRecapCard } from '@/components/app/HomeWeekRecapCard'
import { PremiumHomeWelcomeAnimation } from '@/components/subscription/PremiumHomeWelcomeAnimation'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCountUp } from '@/hooks/useCountUp'
import { useMyProfile } from '@/hooks/useProfile'
import { useNutritionDay } from '@/hooks/useNutritionDay'
import { useNutritionSettings } from '@/hooks/useNutritionSettings'
import { useResolvedWeightGoal } from '@/hooks/useWeightGoal'
import { useCoachPlanOccurrences } from '@/hooks/useCoachPlanOccurrences'
import { useScheduledSessions } from '@/hooks/useScheduledSessions'
import { useMyLastCompletedWorkout } from '@/hooks/useWorkouts'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { toDateKey } from '@/lib/nutrition/dates'
import { getMealTypeForNow } from '@/lib/nutrition/meal-for-time'
import { MEAL_LABELS } from '@/lib/nutrition/types'
import { resolveDisplayName } from '@/lib/profile/resolve-display-name'
import { earliestOccurrence } from '@/lib/schedule/coach-plan-occurrences'
import {
  getNextScheduledOccurrence,
  getTodayOccurrences,
} from '@/lib/schedule/expand-occurrences'

export const Route = createFileRoute('/app/')({
  component: AppHomePage,
})

function formatCalories(value: number) {
  return Math.round(value).toLocaleString('fr-FR')
}

function AppHomePage() {
  const { user } = useAuth()
  const { data: profile } = useMyProfile()
  const displayName = resolveDisplayName(profile?.display_name, user ?? null) || null

  const { data: sessionsResult } = useScheduledSessions()
  const { data: lastWorkout, isLoading: lastWorkoutLoading } = useMyLastCompletedWorkout()
  const sessions = useMemo(() => sessionsResult?.sessions ?? [], [sessionsResult])

  // P1-04 : les séances du plan coach rejoignent l'accueil.
  const [coachRangeStart, coachRangeEnd] = useMemo(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    return [start, addDays(start, 60)] as const
  }, [])
  const coachOccurrences = useCoachPlanOccurrences(coachRangeStart, coachRangeEnd)

  const todaySession = useMemo(() => {
    const today = getTodayOccurrences(sessions)
    const todayKey = toDateKey(new Date())
    return today[0] ?? coachOccurrences.find((item) => item.date === todayKey) ?? null
  }, [sessions, coachOccurrences])

  const nextSession = useMemo(
    () =>
      earliestOccurrence(
        getNextScheduledOccurrence(sessions, {
          completedWorkouts: lastWorkout ? [lastWorkout] : [],
        }),
        coachOccurrences[0],
      ),
    [sessions, lastWorkout, coachOccurrences],
  )

  const { data: weightGoal, isLoading: weightGoalLoading } = useResolvedWeightGoal()
  const today = toDateKey(new Date())
  const mealType = getMealTypeForNow()
  const { data: settings, isLoading: settingsLoading } = useNutritionSettings()
  const { data: daySummary } = useNutritionDay(today, settings)

  const isOnboarded = Boolean(settings?.onboarded_at)
  const consumed = Math.round(daySummary?.totals.calories ?? 0)
  const target = daySummary?.targets.calories ?? settings?.daily_calorie_target ?? 0
  const remaining = Math.round(daySummary?.remainingCalories ?? target)
  const overTarget = isOnboarded && remaining < 0
  const headlineCalories = overTarget ? Math.abs(remaining) : Math.max(remaining, 0)
  const progress = target > 0 ? Math.min((consumed / target) * 100, 100) : 0
  const addMealLabel = MEAL_LABELS[mealType].toLowerCase()
  // Chiffre et jauge animés (count-up depuis 0 à l'ouverture, statiques en reduced-motion).
  const animatedHeadline = useCountUp(isOnboarded ? headlineCalories : 0, 700)
  const animatedProgress = useCountUp(isOnboarded ? progress : 0, 700)

  return (
    <div className="flex flex-col gap-4">
      <PremiumHomeWelcomeAnimation />
      <HomePageHeader
        displayName={displayName}
        avatarUrl={profile?.avatar_url}
        isPremium={profile?.is_premium ?? false}
      />

      <CoachInvitationsBanner />
      <CoachSharingRequestBanner />

      <HomeClassCards />

      <HomeSessionHero todaySession={todaySession} nextSession={nextSession} />

      <CycleDiscoveryCard />

      <HomeWeekRecapCard />

      <HomeFirstStepsCard
        onboarded={isOnboarded}
        todayCalories={consumed}
        hasWorkout={Boolean(lastWorkout)}
        loading={settings === undefined || lastWorkoutLoading}
        today={today}
        mealType={mealType}
      />

      <div className="flex gap-3">
        <Button variant="tonal" className="min-h-12 flex-1" asChild>
          <Link to="/app/goals" search={{}}>
            <Target className="size-[18px]" strokeWidth={1.75} aria-hidden />
            Objectif
          </Link>
        </Button>
        <Button variant="tonal" className="min-h-12 flex-1" asChild>
          <Link to="/app/planning">
            <CalendarDays className="size-[18px]" strokeWidth={1.75} aria-hidden />
            Calendrier
          </Link>
        </Button>
      </div>

      <section className="flex items-center gap-4 rounded-[20px] bg-surface px-5 py-4">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="m-0 text-base font-bold">Objectif poids</h2>
          {weightGoalLoading ? (
            <Skeleton className="mt-1 h-4 w-40" data-testid="home-weight-goal-loading" />
          ) : (
            <p className="m-0 text-sm leading-[1.45] text-text2">
              {weightGoal
                ? `${weightGoal.current_weight_kg.toFixed(1).replace('.', ',')} → ${weightGoal.target_weight_kg.toFixed(1).replace('.', ',')} kg`
                : 'Fixez un cap pour suivre votre progression.'}
            </p>
          )}
        </div>
        {weightGoalLoading ? (
          <Skeleton className="h-11 w-20 rounded-[22px]" />
        ) : (
          <Button variant="define" asChild>
            <Link to="/app/goals" search={{}}>
              {weightGoal ? 'Voir' : 'Définir'}
            </Link>
          </Button>
        )}
      </section>

      <section className="relative flex flex-col gap-4 rounded-[20px] bg-surface p-5">
        <Link
          to="/app/diet"
          search={{ date: today }}
          className="absolute inset-0 z-0 rounded-[20px]"
          aria-label="Ouvrir le journal nutrition"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <h2 className="pointer-events-none m-0 text-base font-bold">
            Diète aujourd&apos;hui
          </h2>
          {settingsLoading ? null : isOnboarded ? (
            <Button
              variant="define"
              className="gap-1.5 px-3.5 text-sage"
              asChild
            >
              <Link
                to="/app/diet/add"
                search={{ date: today, mealType }}
                aria-label={`Ajouter au ${addMealLabel}`}
              >
                <Plus className="size-4" strokeWidth={2} aria-hidden />
                Ajouter
              </Link>
            </Button>
          ) : (
            // Non configuré : le journal ouvre l'assistant d'objectifs.
            <Button variant="define" className="gap-1.5 px-3.5" asChild>
              <Link to="/app/diet" search={{ date: today }} data-testid="home-diet-configure">
                <Settings2 className="size-4" strokeWidth={2} aria-hidden />
                Configurer
              </Link>
            </Button>
          )}
        </div>

        <div className="pointer-events-none relative z-10 flex flex-col gap-4">
          {settingsLoading ? (
            <div className="flex flex-col gap-3" aria-busy="true" data-testid="home-diet-loading">
              <span className="sr-only">Chargement de la diète</span>
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-2 w-full rounded" />
              <Skeleton className="h-3 w-full" />
            </div>
          ) : isOnboarded ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-[28px] font-bold tabular-nums">
                  <span aria-hidden>{formatCalories(animatedHeadline)}</span>
                  <span className="sr-only">{formatCalories(headlineCalories)}</span>
                </span>
                <span className="text-sm text-text2">
                  {overTarget ? 'kcal dépassées' : 'kcal restantes'}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <div
                  role="progressbar"
                  aria-label="Calories consommées"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress)}
                  aria-valuetext={`${formatCalories(consumed)} sur ${formatCalories(target)} kcal`}
                  className="h-2 overflow-hidden rounded bg-surface2"
                >
                  {progress > 0 ? (
                    <div
                      className="h-2 rounded bg-sage"
                      style={{ width: `${animatedProgress}%` }}
                    />
                  ) : null}
                </div>
                <div className="flex justify-between text-[13px] text-text2">
                  <span>
                    {consumed > 0
                      ? `${formatCalories(consumed)} consommées`
                      : 'Aucun repas ajouté'}
                  </span>
                  <span>Objectif {formatCalories(target)}</span>
                </div>
              </div>
            </>
          ) : (
            <p className="m-0 text-sm text-text2">
              Configurez vos objectifs pour suivre vos calories.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
