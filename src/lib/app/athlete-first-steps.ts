/**
 * « Premiers pas » de l'accueil athlète : objectifs → premier repas → première séance.
 * L'état « fait » se déduit des données déjà chargées par l'accueil (aucune table dédiée).
 */

import type { NextStep } from '@/lib/coach/coach-onboarding'
import type { TipStorage } from '@/lib/ui/dismissible-tip'
import type { MealType } from '@/lib/nutrition/types'

export type AthleteFirstStepId = 'goals' | 'meal' | 'workout'

export type AthleteFirstStepsInput = {
  /** Objectifs nutrition configurés (`nutrition_settings.onboarded_at`). */
  onboarded: boolean
  /** Au moins un aliment journalisé (aujourd'hui ou avant). */
  hasMeal: boolean
  /** Au moins une séance terminée. */
  hasWorkout: boolean
  /** Date du journal (clé `yyyy-MM-dd`) et repas du moment, pour l'ajout direct. */
  today: string
  mealType: MealType
}

export function athleteFirstSteps({
  onboarded,
  hasMeal,
  hasWorkout,
  today,
  mealType,
}: AthleteFirstStepsInput): NextStep<AthleteFirstStepId>[] {
  return [
    {
      id: 'goals',
      title: 'Configurer vos objectifs',
      description: 'Calories et macros calculées pour vous, en 1 minute.',
      why: null,
      to: '/app/diet',
      search: { date: today },
      done: onboarded,
    },
    {
      id: 'meal',
      title: 'Ajouter votre premier repas',
      description: 'Recherchez un aliment ou scannez un code-barres.',
      why: null,
      // Sans objectifs, le journal ouvre d'abord l'assistant.
      to: onboarded ? '/app/diet/add' : '/app/diet',
      search: onboarded ? { date: today, mealType } : { date: today },
      done: hasMeal,
    },
    {
      id: 'workout',
      title: 'Terminer votre première séance',
      description: 'Choisissez une séance prête à l’emploi et suivez le guide.',
      why: null,
      to: '/app/sessions',
      done: hasWorkout,
    },
  ]
}

export type FirstStepsDisplay = 'hidden' | 'checklist' | 'celebrate' | 'retire'

/**
 * - `checklist` : au moins une étape reste à faire ;
 * - `celebrate` : tout est fait et la liste avait déjà été vue incomplète (petit bravo, une fois) ;
 * - `retire` : tout était déjà fait à la première visite (compte existant) : on retire sans fête.
 */
export function resolveFirstStepsDisplay({
  visible,
  loading,
  allDone,
  seenIncomplete,
}: {
  visible: boolean
  loading: boolean
  allDone: boolean
  seenIncomplete: boolean
}): FirstStepsDisplay {
  if (!visible || loading) return 'hidden'
  if (!allDone) return 'checklist'
  return seenIncomplete ? 'celebrate' : 'retire'
}

export function firstStepsSeenKey(userId: string) {
  return `rcoach:first-steps-seen:${userId}`
}

function resolveStorage(storage?: TipStorage | null): TipStorage | null {
  if (storage !== undefined) return storage
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** La checklist a été affichée avec au moins une étape à faire. */
export function wasFirstStepsSeen(userId: string | null | undefined, storage?: TipStorage | null) {
  const store = resolveStorage(storage)
  if (!userId || !store) return false
  try {
    return store.getItem(firstStepsSeenKey(userId)) === '1'
  } catch {
    return false
  }
}

export function markFirstStepsSeen(userId: string | null | undefined, storage?: TipStorage | null) {
  const store = resolveStorage(storage)
  if (!userId || !store) return
  try {
    store.setItem(firstStepsSeenKey(userId), '1')
  } catch {
    // Stockage indisponible : au pire, pas de petit bravo final.
  }
}
