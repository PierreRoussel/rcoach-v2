import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'

import { AthleteEmptyState } from '@/components/app/AthleteEmptyState'
import { DietDayCarousel } from '@/components/nutrition/DietDayCarousel'
import { DietDayPanel } from '@/components/nutrition/DietDayPanel'
import { NutritionHintFab } from '@/components/nutrition/NutritionHintFab'
import { NutritionOnboardingWizard } from '@/components/nutrition/NutritionOnboardingWizard'
import { NutritionSyncFailedBanner } from '@/components/nutrition/NutritionSyncFailedBanner'
import { GoalsHomeSummaryTile } from '@/components/goals/GoalsHomeSummaryTile'
import { Button } from '@/components/ui/button'
import { AnimateIn, ListSkeleton, QueryErrorState } from '@/design-system'
import { useDietEntranceAnimation } from '@/hooks/useDietEntranceAnimation'
import { runNutritionSync } from '@/hooks/useNutritionSync'
import { useNutritionSettings } from '@/hooks/useNutritionSettings'
import { useNutritionStreakGamificationActions } from '@/components/nutrition/nutrition-streak-gamification-context'
import { useNutritionStreak } from '@/hooks/useNutritionStreak'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { usePendingNutritionSyncSummary } from '@/hooks/usePendingNutritionSync'
import { useWeightGoal } from '@/hooks/useWeightGoal'
import { DIET_FIRST_RUN_COPY } from '@/lib/app/athlete-first-run'
import { hasNutritionSetup, isNutritionConfigured } from '@/lib/nutrition/onboarding'
import { toDateKey } from '@/lib/nutrition/dates'
import { useAuth } from '@/lib/nhost/AuthProvider'

const dietSearchSchema = z.object({
  date: z.string().optional(),
})

export const Route = createFileRoute('/app/diet/')({
  validateSearch: dietSearchSchema,
  component: DietPage,
})

const NUTRITION_ONBOARDING_DISMISSED_KEY = 'nutrition-onboarding-dismissed'

function DietPage() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate({ from: '/app/diet/' })
  const search = Route.useSearch()
  const urlDate = search.date ?? toDateKey(new Date())
  const [activeDate, setActiveDate] = useState(urlDate)
  const [isRetryingSync, setIsRetryingSync] = useState(false)
  const {
    data: settings,
    isLoading: settingsLoading,
    error: settingsError,
    refetch: refetchSettings,
  } = useNutritionSettings()
  const { data: weightGoal } = useWeightGoal()
  const { streak, isFrozen, validatedToday } = useNutritionStreak(settings?.daily_calorie_target ?? 0)
  const { reconcileOnDietPageOpen, isStreakDataReady } = useNutritionStreakGamificationActions()
  const reconcileOnDietPageOpenRef = useRef(reconcileOnDietPageOpen)
  reconcileOnDietPageOpenRef.current = reconcileOnDietPageOpen
  const hasReconciledDietOpenRef = useRef(false)
  const { data: syncSummary } = usePendingNutritionSyncSummary()
  const pendingSyncCount = syncSummary?.pending ?? 0
  const failedSyncCount = syncSummary?.failed ?? 0
  const isOnline = useOnlineStatus()
  const shouldAnimateEntrance = useDietEntranceAnimation()
  const [wizardDismissed, setWizardDismissed] = useState(
    () => sessionStorage.getItem(NUTRITION_ONBOARDING_DISMISSED_KEY) === '1',
  )

  useEffect(() => {
    setActiveDate(urlDate)
  }, [urlDate])

  // `undefined` = lecture jamais aboutie (erreur, hors ligne) : ne pas redemander la configuration.
  const setupStatusReady = settings !== undefined && weightGoal !== undefined
  const hasSetup = hasNutritionSetup(settings, weightGoal)
  const needsOnboarding = setupStatusReady && !settingsLoading && !hasSetup
  const showWizard = needsOnboarding && !wizardDismissed
  const showNutritionConfigCard =
    setupStatusReady &&
    !settingsLoading &&
    !isNutritionConfigured(settings) &&
    wizardDismissed

  useEffect(() => {
    if (!isStreakDataReady || hasReconciledDietOpenRef.current) {
      return
    }

    hasReconciledDietOpenRef.current = true
    void reconcileOnDietPageOpenRef.current()
  }, [isStreakDataReady])

  useEffect(() => {
    return () => {
      hasReconciledDietOpenRef.current = false
    }
  }, [])

  const handleDateChange = useCallback((nextDate: string) => {
    setActiveDate(nextDate)
    void navigate({
      search: { date: nextDate },
      replace: true,
    })
  }, [navigate])

  async function retryPendingSync() {
    if (!isOnline || isRetryingSync) {
      return
    }

    setIsRetryingSync(true)

    try {
      await runNutritionSync(nhost, queryClient)
    } finally {
      setIsRetryingSync(false)
    }
  }

  const statusBanners =
    !isOnline || pendingSyncCount > 0 || failedSyncCount > 0 ? (
      <div className="space-y-2">
        {!isOnline ? (
          <p className="rounded-[20px] bg-surface px-4 py-3 text-xs text-text2">
            Mode hors ligne — vos modifications seront synchronisées à la reconnexion.
          </p>
        ) : null}
        {pendingSyncCount > 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-[20px] bg-surface px-4 py-3 text-xs text-text2">
            <p>
              {pendingSyncCount} modification{pendingSyncCount > 1 ? 's' : ''} en attente de
              synchronisation.
            </p>
            {isOnline ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="shrink-0"
                disabled={isRetryingSync}
                onClick={() => void retryPendingSync()}
              >
                {isRetryingSync ? 'Sync…' : 'Réessayer'}
              </Button>
            ) : null}
          </div>
        ) : null}
        {failedSyncCount > 0 ? (
          <NutritionSyncFailedBanner
            count={failedSyncCount}
            userId={user?.id ?? null}
            isOnline={isOnline}
            onSync={() => runNutritionSync(nhost, queryClient)}
          />
        ) : null}
      </div>
    ) : null

  const nutritionConfigCard = (
    <AthleteEmptyState
      variant="card"
      title={DIET_FIRST_RUN_COPY.title}
      help={{ slug: 'journal-alimentaire', label: 'journal alimentaire' }}
      testId="diet-first-run"
      actions={
        <>
          <Button type="button" variant="pill" onClick={() => setWizardDismissed(false)}>
            Configurer mes objectifs
          </Button>
          <Button variant="soft" asChild>
            <Link to="/app/diet/settings">Ouvrir les réglages</Link>
          </Button>
        </>
      }
    >
      {DIET_FIRST_RUN_COPY.body}
    </AthleteEmptyState>
  )

  return (
    <div className="space-y-4 pb-4">
      {/* Titre de page pour les lecteurs d'écran : l'en-tête visible est le carrousel de jours. */}
      <h1 className="sr-only">Diète</h1>
      {statusBanners ? (
        shouldAnimateEntrance ? (
          <AnimateIn delay={0}>{statusBanners}</AnimateIn>
        ) : (
          statusBanners
        )
      ) : null}

      {settingsLoading ? (
        shouldAnimateEntrance ? (
          <AnimateIn delay={80}>
            <ListSkeleton rows={3} label="Chargement du journal nutrition" />
          </AnimateIn>
        ) : (
          <ListSkeleton rows={3} label="Chargement du journal nutrition" />
        )
      ) : settings ? (
        <DietDayCarousel
          date={activeDate}
          onDateChange={handleDateChange}
          animateEntrance={shouldAnimateEntrance}
          renderDay={(day) => (
            <DietDayPanel
              date={day}
              settings={settings}
              streak={streak}
              isFrozen={isFrozen}
              validatedToday={validatedToday}
              animateEntrance={shouldAnimateEntrance && day === activeDate}
            />
          )}
        />
      ) : settings === undefined ? (
        <QueryErrorState
          error={settingsError}
          onRetry={() => void refetchSettings()}
          fallbackMessage="Impossible de charger vos réglages nutrition."
        />
      ) : null}

      {weightGoal ? (
        shouldAnimateEntrance ? (
          <AnimateIn delay={280}>
            <GoalsHomeSummaryTile />
          </AnimateIn>
        ) : (
          <GoalsHomeSummaryTile />
        )
      ) : null}

      {showNutritionConfigCard ? (
        shouldAnimateEntrance ? (
          <AnimateIn delay={320}>{nutritionConfigCard}</AnimateIn>
        ) : (
          nutritionConfigCard
        )
      ) : null}

      {settings && isNutritionConfigured(settings) && !showWizard ? (
        <NutritionHintFab anchorDate={activeDate} settings={settings} />
      ) : null}

      <NutritionOnboardingWizard
        open={showWizard}
        onOpenChange={(open) => {
          if (!open) {
            sessionStorage.setItem(NUTRITION_ONBOARDING_DISMISSED_KEY, '1')
            setWizardDismissed(true)
          }
        }}
        onCompleted={() => {
          sessionStorage.removeItem(NUTRITION_ONBOARDING_DISMISSED_KEY)
          setWizardDismissed(false)
        }}
      />
    </div>
  )
}
