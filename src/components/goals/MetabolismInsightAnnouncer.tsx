import { useIsMutating } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'

import { MetabolismInsightOverlay } from '@/components/goals/MetabolismInsightOverlay'
import { useSubscriptionOverlay } from '@/components/subscription/subscription-overlay-context'
import { useAdaptiveDecision } from '@/hooks/useAdaptiveDecision'
import { useNutritionSettings } from '@/hooks/useNutritionSettings'
import { useNutritionLogHistory } from '@/hooks/useNutritionStreak'
import { useMyProfile } from '@/hooks/useProfile'
import { useSubscriptionSummary } from '@/hooks/useSubscription'
import { useUserMeasurements } from '@/hooks/useUserMeasurements'
import { useWeightEntries } from '@/hooks/useWeightEntries'
import { useResolvedWeightGoal } from '@/hooks/useWeightGoal'
import { ADAPTIVE_WINDOW_DAYS } from '@/lib/goals/adaptive-calorie-target'
import { readGoalCoachingRemindersDisabled } from '@/lib/goals/goal-coaching-storage'
import {
  isMetabolismCheckDue,
  readMetabolismAnnouncement,
  resolveMetabolismInsight,
  writeMetabolismAnnouncement,
  type MetabolismInsight,
} from '@/lib/goals/metabolism-announcement'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { addDays, toDateKey } from '@/lib/nutrition/dates'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

/** Écrans où l'annonce peut s'ouvrir : jamais pendant une saisie ou une séance. */
const ANNOUNCEMENT_PATHS = new Set(['/app', '/app/goals', '/app/diet'])
/** Laisse passer les célébrations déclenchées par la même pesée (palier, objectif atteint). */
const OPEN_DELAY_MS = 1200

function hasOpenDialog() {
  return document.querySelector('[role="dialog"], [role="alertdialog"]') != null
}

/**
 * Annonce la dépense estimée dès que le journal et les pesées suffisent, le plus souvent
 * juste après une pesée. Réservé à Premium, comme la carte « Ajuster mon objectif ».
 */
export function MetabolismInsightAnnouncer() {
  const { user } = useAuth()
  const userId = user?.id
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const subscriptionOverlay = useSubscriptionOverlay()
  const { isPremium, isLoading: subscriptionLoading } = useSubscriptionSummary()
  const { data: profile, isLoading: profileLoading } = useMyProfile()
  const { data: goal, isLoading: goalLoading } = useResolvedWeightGoal()
  const { data: weights } = useWeightEntries()
  const { data: settings } = useNutritionSettings()
  const { data: measurements, isLoading: measurementsLoading } = useUserMeasurements()
  const { decision } = useAdaptiveDecision()
  const workoutInProgress = useActiveWorkoutStore((state) => state.startedAt != null)
  const isSaving = useIsMutating() > 0
  const [shown, setShown] = useState<MetabolismInsight | null>(null)

  const remindersEnabled =
    profile?.goal_coaching_reminders_enabled ?? !readGoalCoachingRemindersDisabled()
  const canAnnounce =
    Boolean(userId) &&
    shown == null &&
    isPremium &&
    !subscriptionLoading &&
    !profileLoading &&
    !goalLoading &&
    !measurementsLoading &&
    remindersEnabled &&
    !subscriptionOverlay &&
    !workoutInProgress &&
    ANNOUNCEMENT_PATHS.has(pathname.replace(/\/$/, ''))

  const checkDue = useMemo(
    () =>
      canAnnounce && userId && weights
        ? isMetabolismCheckDue({
            weights,
            announcement: readMetabolismAnnouncement(userId),
            decision,
          })
        : false,
    [canAnnounce, decision, userId, weights],
  )

  const today = toDateKey(new Date())
  const currentCalories = settings?.daily_calorie_target ?? 0
  const history = useNutritionLogHistory(
    addDays(today, -(ADAPTIVE_WINDOW_DAYS - 1)),
    today,
    currentCalories,
    checkDue && settings != null,
  )

  const insight = useMemo(
    () =>
      checkDue && userId && weights && settings && history.data
        ? resolveMetabolismInsight({
            meals: history.data,
            weights,
            currentCalories: settings.daily_calorie_target,
            goal: goal ?? null,
            sex: measurements?.sex ?? null,
            announcement: readMetabolismAnnouncement(userId),
            decision,
          })
        : null,
    [checkDue, decision, goal, history.data, measurements?.sex, settings, userId, weights],
  )

  // Lue à l'ouverture : une requête rafraîchie pendant le délai ne doit pas le relancer.
  const latestInsight = useRef(insight)
  useEffect(() => {
    latestInsight.current = insight
  }, [insight])

  const isReady = insight != null && !isSaving
  useEffect(() => {
    if (!isReady || !userId) return
    const timer = window.setInterval(() => {
      const next = latestInsight.current
      if (!next || hasOpenDialog()) return
      window.clearInterval(timer)
      writeMetabolismAnnouncement(userId, next.observation.maintenance)
      setShown(next)
    }, OPEN_DELAY_MS)
    return () => window.clearInterval(timer)
  }, [isReady, userId])

  if (!shown) return null
  return <MetabolismInsightOverlay insight={shown} onClose={() => setShown(null)} />
}
