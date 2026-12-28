import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

import { useUpsertNutritionSettings } from '@/hooks/useNutritionSettings'
import {
  readAdaptiveDecision,
  writeAdaptiveDecision,
  type AdaptiveDecision,
} from '@/lib/goals/adaptive-calorie-target'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { formatCalories } from '@/lib/nutrition/nutrient-math'

const DECISION_CHANGED_EVENT = 'rcoach:adaptive-decision-changed'

/**
 * Décision sur la cible calorique adaptative, partagée entre la carte « Ajuster mon
 * objectif » et l'annonce plein écran : accepter dans l'une met l'autre en pause, sinon
 * la carte restée montée proposerait aussitôt un second ajustement.
 */
export function useAdaptiveDecision() {
  const { user } = useAuth()
  const userId = user?.id
  const upsertNutrition = useUpsertNutritionSettings()
  const [decision, setDecision] = useState<AdaptiveDecision | null>(() =>
    userId ? readAdaptiveDecision(userId) : null,
  )

  useEffect(() => {
    const refresh = () => setDecision(userId ? readAdaptiveDecision(userId) : null)
    refresh()
    window.addEventListener(DECISION_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(DECISION_CHANGED_EVENT, refresh)
  }, [userId])

  const record = useCallback(
    (next: AdaptiveDecision['decision']) => {
      if (!userId) return
      writeAdaptiveDecision(userId, next)
      window.dispatchEvent(new Event(DECISION_CHANGED_EVENT))
    },
    [userId],
  )

  /** Enregistre la nouvelle cible ; false si l'enregistrement a échoué (rien n'est décidé). */
  async function accept(calories: number): Promise<boolean> {
    if (!userId) return false
    try {
      await upsertNutrition.mutateAsync({ daily_calorie_target: calories })
    } catch {
      toast.error('Objectif non enregistré. Réessayez.')
      return false
    }
    toast(`Objectif calorique : ${formatCalories(calories)}\u00a0kcal par jour`, { duration: 3000 })
    record('accepted')
    return true
  }

  return {
    decision,
    accept,
    dismiss: () => record('dismissed'),
    isPending: upsertNutrition.isPending,
  }
}
