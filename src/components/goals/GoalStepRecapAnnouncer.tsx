import { useIsMutating } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'

import { GoalStepRecapOverlay } from '@/components/goals/GoalStepRecapOverlay'
import { useSubscriptionOverlay } from '@/components/subscription/subscription-overlay-context'
import { useWeightEntries } from '@/hooks/useWeightEntries'
import { useResolvedWeightGoal } from '@/hooks/useWeightGoal'
import { buildGoalPath } from '@/lib/goals/goal-path'
import {
  buildGoalStepRecap,
  checkGoalSteps,
  goalStepKey,
  readGoalStepProgress,
  writeGoalStepProgress,
  type GoalStepRecap,
} from '@/lib/goals/goal-step-recap'
import { resolveGoalChartProjection } from '@/lib/goals/weight-goal'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { hasOpenDialog, isAnnouncementPath } from '@/lib/ui/announcement-gate'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

/** Avant l'annonce du métabolisme (1,2 s) : l'étape franchie passe en premier. */
const OPEN_DELAY_MS = 500

/**
 * Ouvre le récap plein écran quand une pesée fait franchir une étape de l'objectif, qu'elle
 * soit notée ici, depuis un autre écran ou importée.
 */
export function GoalStepRecapAnnouncer() {
  const { user } = useAuth()
  const userId = user?.id
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const subscriptionOverlay = useSubscriptionOverlay()
  const { data: goal } = useResolvedWeightGoal()
  const { data: entries } = useWeightEntries()
  const workoutInProgress = useActiveWorkoutStore((state) => state.startedAt != null)
  const isSaving = useIsMutating() > 0
  const [shown, setShown] = useState<GoalStepRecap | null>(null)

  const path = useMemo(
    () =>
      goal && entries ? buildGoalPath(goal, entries, resolveGoalChartProjection(goal, null)) : null,
    [entries, goal],
  )
  const goalKey = goal ? goalStepKey(goal) : null
  const canAnnounce =
    shown == null &&
    !isSaving &&
    !subscriptionOverlay &&
    !workoutInProgress &&
    isAnnouncementPath(pathname)

  useEffect(() => {
    if (!userId || !path || !goalKey || !entries) return
    const check = checkGoalSteps(path, goalKey, readGoalStepProgress(userId))
    if (check.action === 'none') return
    if (check.action === 'store') {
      writeGoalStepProgress(userId, { goalKey, reached: check.reached })
      return
    }
    if (!canAnnounce) return

    const recap = buildGoalStepRecap(path, entries, check.reached, check.previouslyReached)
    const timer = window.setInterval(() => {
      if (hasOpenDialog()) return
      window.clearInterval(timer)
      writeGoalStepProgress(userId, { goalKey, reached: check.reached })
      setShown(recap)
    }, OPEN_DELAY_MS)
    return () => window.clearInterval(timer)
  }, [canAnnounce, entries, goalKey, path, userId])

  if (!shown) return null
  return <GoalStepRecapOverlay recap={shown} onClose={() => setShown(null)} />
}
