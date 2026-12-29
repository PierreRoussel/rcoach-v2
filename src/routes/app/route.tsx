import {
  createFileRoute,
  Link,
  Outlet,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import { Capacitor } from '@capacitor/core'
import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { toast } from 'sonner'

import { CatalogImportToastEffect } from '@/components/app/CatalogImportToastEffect'
import { GoalCoachingProvider } from '@/components/goals/GoalCoachingProvider'
import { GoalStepRecapAnnouncer } from '@/components/goals/GoalStepRecapAnnouncer'
import { MetabolismInsightAnnouncer } from '@/components/goals/MetabolismInsightAnnouncer'
import { NutritionStreakGamificationProvider } from '@/components/nutrition/NutritionStreakGamificationProvider'
import { SubscriptionLifecycleProvider } from '@/components/subscription/SubscriptionLifecycleProvider'
import { AccentEntitlementGuard } from '@/components/app/AccentEntitlementGuard'
import { PendingMarkerErase } from '@/components/cycle/PendingMarkerErase'
import { AppWelcomeHeader } from '@/components/app/AppWelcomeHeader'
import { ActiveWorkoutProgressBar } from '@/components/workout/ActiveWorkoutProgressBar'
import { ActiveWorkoutResumeFab } from '@/components/workout/ActiveWorkoutResumeFab'
import { ActiveWorkoutTimerDrivers } from '@/components/workout/ActiveWorkoutTimerDrivers'
import { Button } from '@/components/ui/button'
import { AppBottomNav, SkipLink } from '@/design-system'
import {
  requireAppOnboardingComplete,
  requireAuthenticatedUser,
} from '@/lib/auth/guards'
import { isSocialHomePath } from '@/lib/app/main-nav'
import { resolveDisplayName } from '@/lib/profile/resolve-display-name'
import { flushSyncQueue } from '@/lib/graphql/sync-queue'
import { GlobalConfirmDialog } from '@/components/ui/GlobalConfirmDialog'
import { PendingWorkoutSyncBanner } from '@/components/workout/PendingWorkoutSyncBanner'
import { recoverSavingDraft } from '@/lib/workout/finished-draft-sync'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { useActivityStore } from '@/lib/activity/activity-store'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { startSessionNotification } from '@/lib/workout/session-notification'
import { describeResumedWorkout } from '@/lib/workout/resumed-workout-message'
import { useExerciseMergeRemap } from '@/hooks/useExerciseMergeRemap'
import { useMyProfile } from '@/hooks/useProfile'
import { useFocusMainOnNavigation } from '@/hooks/useFocusMainOnNavigation'
import { useNutritionSync } from '@/hooks/useNutritionSync'
import { useSocialNavBadgeCount, useRefreshFriendMotivationsOnAppResume } from '@/hooks/useFriends'
import { createSectionNotFoundRedirect } from '@/lib/router/section-not-found-redirect'
import { cn } from '@/lib/utils'

const GroupClassBackgroundSync = lazy(() => import('@/components/group-class/GroupClassBackgroundSync'))

export const Route = createFileRoute('/app')({
  beforeLoad: async ({ location }) => {
    await requireAuthenticatedUser({ location })

    if (location.pathname === '/app/onboarding') {
      return
    }

    await requireAppOnboardingComplete()
  },
  component: AppLayout,
  notFoundComponent: createSectionNotFoundRedirect('/app'),
})

const APP_MAIN_ID = 'app-main'

// Chargé seulement pendant une séance : tient l'entrée de l'app sous son budget.
const ActivityResumeFab = lazy(() =>
  import('@/components/activity/ActivityResume').then((module) => ({ default: module.ActivityResumeFab })),
)

// Construit pour Android seulement : le site web n'embarque rien pour la montre.
const ActivityWatchSync =
  import.meta.env.MODE === 'android' ? lazy(() => import('@/components/activity/ActivityWatchSync')) : null

function AppLayout() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { data: profile } = useMyProfile()
  const hydrate = useActiveWorkoutStore((state) => state.hydrate)
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const isOnboarding = pathname === '/app/onboarding'
  const isHome = pathname === '/app' || pathname === '/app/'
  const isDiet = pathname.startsWith('/app/diet')
  const isSessions = pathname.startsWith('/app/sessions')
  const isPlanning = pathname.startsWith('/app/planning')
  const isProfile = pathname.startsWith('/app/profile')
  const isSocialHome = isSocialHomePath(pathname)
  const isActiveWorkout = pathname.startsWith('/app/workout/active')
  // Autres sports : écrans pleins, sans en-tête ni barre de navigation.
  const isSport = /^\/app\/sport(\/|$)/.test(pathname)
  const hasActivity = useActivityStore((state) => state.draft !== null)
  const hasGps = useActivityStore((state) => state.draft?.setup?.gps === true)
  useEffect(() => {
    if (import.meta.env.MODE === 'android' && hasGps) {
      void import('@/components/activity/formats/distance/gps-driver').then(({ startGpsDriver }) => startGpsDriver())
    }
  }, [hasGps])
  const isCatalogue = pathname.startsWith('/app/catalogue')
  // Fiche séance du catalogue : barre d'actions en bas à la place de la navigation.
  const isCatalogueDetail = /^\/app\/catalogue\/[^/]+\/?$/.test(pathname)
  // Home / Diète / Séances / Planning / Social / Profil portent leur propre en-tête.
  const hideChromeHeader =
    isHome ||
    isDiet ||
    isSessions ||
    isPlanning ||
    isProfile ||
    isSocialHome ||
    isCatalogue ||
    isSport ||
    isActiveWorkout
  const hideBottomNav = isActiveWorkout || isSport || isCatalogueDetail
  const mainRef = useRef<HTMLElement>(null)
  useFocusMainOnNavigation(mainRef)

  useNutritionSync()
  useExerciseMergeRemap()
  useSocialNavBadgeCount()
  useRefreshFriendMotivationsOnAppResume()

  useEffect(() => {
    void useActivityStore.getState().hydrate()
    void hydrate().then(async (restored) => {
      // Android : rejoue d'abord ce qui a été fait depuis la notification, app fermée.
      await startSessionNotification({
        onOpen: () => void navigate({ to: '/app/workout/active' }),
      }).catch(() => undefined)
      if (!restored || !useActiveWorkoutStore.getState().startedAt) return
      // Séance restaurée après fermeture de l'app : rassurer et proposer d'y revenir.
      const { title, description } = describeResumedWorkout(
        useActiveWorkoutStore.getState().exercises,
      )
      const onWorkoutScreen = window.location.pathname.startsWith('/app/workout/active')
      toast(title, {
        id: 'workout-resumed',
        description,
        action: onWorkoutScreen
          ? undefined
          : {
              label: 'Reprendre',
              onClick: () => void navigate({ to: '/app/workout/active' }),
            },
      })
    })
    // RS-P0-02 : séance terminée dont l'enregistrement a été interrompu (app tuée).
    void recoverSavingDraft(nhost)
      .then((status) => {
        if (status === 'saved') {
          void queryClient.invalidateQueries({ queryKey: ['workouts'] })
        }
      })
      .finally(async () => {
        if ((await flushSyncQueue(nhost)) > 0) {
          void queryClient.invalidateQueries({ queryKey: ['workouts'] })
        }
      })
  }, [hydrate, navigate, nhost, queryClient])

  const showCoachLink =
    profile?.role === 'coach' || profile?.role === 'both'

  if (isOnboarding) {
    return <Outlet />
  }

  return (
    <SubscriptionLifecycleProvider>
      <AccentEntitlementGuard />
      <GoalCoachingProvider>
        <NutritionStreakGamificationProvider>
          <div className="mx-auto flex min-h-svh max-w-lg flex-col bg-bg">
            <SkipLink targetId={APP_MAIN_ID} />
            {!hideChromeHeader ? (
              <header className="sticky top-0 z-30 bg-bg pt-safe-header">
                <div className="flex items-center justify-between gap-3 px-5 pb-2.5">
                  <AppWelcomeHeader
                    displayName={
                      resolveDisplayName(profile?.display_name, user ?? null) ||
                      null
                    }
                    userId={user?.id}
                  />
                  {showCoachLink ? (
                    <Button variant="soft" size="sm" className="shrink-0" asChild>
                      <Link to="/coach">Coach</Link>
                    </Button>
                  ) : null}
                </div>
                <ActiveWorkoutProgressBar />
              </header>
            ) : (
              <div className="pt-safe-header" />
            )}

            <main
              ref={mainRef}
              id={APP_MAIN_ID}
              tabIndex={-1}
              className={cn(
                'flex-1 px-5 pb-[100px] pt-5',
                isActiveWorkout && 'pb-6',
                isSport && 'flex flex-col pb-6',
                isHome && 'pt-5',
              )}
            >
              {isSessions ? <CatalogImportToastEffect /> : null}
              {!isActiveWorkout && !isSport ? <PendingWorkoutSyncBanner /> : null}
              <GlobalConfirmDialog />
      <PendingMarkerErase />
      {Capacitor.isNativePlatform() ? (
        <Suspense fallback={null}>
          <GroupClassBackgroundSync />
        </Suspense>
      ) : null}
              <Outlet />
            </main>

            {/* Hors écran séance : le repos continue (décompte, bips et vibration de fin). */}
            {!isActiveWorkout ? <ActiveWorkoutTimerDrivers /> : null}
            {!isActiveWorkout && !isSport ? <ActiveWorkoutResumeFab /> : null}
            {hasActivity ? (
              <Suspense fallback={null}>
                <ActivityResumeFab />
                {ActivityWatchSync ? <ActivityWatchSync /> : null}
              </Suspense>
            ) : null}
            {!hideBottomNav ? <AppBottomNav /> : null}
            <GoalStepRecapAnnouncer />
            <MetabolismInsightAnnouncer />
          </div>
        </NutritionStreakGamificationProvider>
      </GoalCoachingProvider>
    </SubscriptionLifecycleProvider>
  )
}
