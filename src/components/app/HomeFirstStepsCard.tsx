import { X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { NextStepsList } from '@/components/coach-onboarding/NextStepsList'
import { Button } from '@/components/ui/button'
import { DrawCheck } from '@/design-system'
import { useDismissibleTip } from '@/hooks/useDismissibleTip'
import { useHasLoggedMeal } from '@/hooks/useHasLoggedMeal'
import {
  athleteFirstSteps,
  markFirstStepsSeen,
  resolveFirstStepsDisplay,
  wasFirstStepsSeen,
} from '@/lib/app/athlete-first-steps'
import { useAuth } from '@/lib/nhost/AuthProvider'
import type { MealType } from '@/lib/nutrition/types'
import { remainingStepsLabel } from '@/lib/coach/coach-onboarding'

type HomeFirstStepsCardProps = {
  onboarded: boolean
  /** Calories du jour (déjà chargées par l'accueil) : un repas aujourd'hui suffit. */
  todayCalories: number
  hasWorkout: boolean
  /** Réglages nutrition ou dernière séance encore en chargement. */
  loading: boolean
  today: string
  mealType: MealType
}

/**
 * Accueil : « Premiers pas » (objectifs → premier repas → première séance), masquable,
 * retirée d'elle-même une fois tout fait, avec un petit bravo si on l'avait vue incomplète.
 */
export function HomeFirstStepsCard({
  onboarded,
  todayCalories,
  hasWorkout,
  loading,
  today,
  mealType,
}: HomeFirstStepsCardProps) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const tip = useDismissibleTip('home-first-steps')
  const [celebration, setCelebration] = useState<'idle' | 'shown' | 'closed'>('idle')

  const mealToday = todayCalories > 0
  // Historique interrogé seulement si la liste est encore affichable et rien n'est saisi aujourd'hui.
  const mealHistory = useHasLoggedMeal(tip.visible && !loading && !mealToday)
  const hasMeal = mealToday || mealHistory.data === true
  const mealLoading = !mealToday && mealHistory.isLoading

  const steps = athleteFirstSteps({ onboarded, hasMeal, hasWorkout, today, mealType })
  const allDone = steps.every((step) => step.done)
  const display = resolveFirstStepsDisplay({
    visible: tip.visible && !mealHistory.isError,
    loading: loading || mealLoading,
    allDone,
    seenIncomplete: wasFirstStepsSeen(userId),
  })

  // Ajustement pendant le rendu : le bravo survit au masquage qui suit.
  if (display === 'celebrate' && celebration === 'idle') setCelebration('shown')

  useEffect(() => {
    if (display === 'checklist') markFirstStepsSeen(userId)
    if (display === 'celebrate' || display === 'retire') tip.dismiss()
    // `tip.dismiss` change à chaque rendu ; seul l'état d'affichage compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [display, userId])

  if (celebration === 'shown') {
    return (
      <section
        className="flex items-center gap-4 rounded-[20px] bg-surface px-5 py-4 animate-in fade-in zoom-in-95 duration-300 motion-reduce:animate-none"
        data-testid="home-first-steps-done"
      >
        <DrawCheck className="size-12 flex-none" />
        <div role="status" className="min-w-0 flex-1">
          <h2 className="m-0 text-base font-bold">C&apos;est parti !</h2>
          <p className="m-0 text-sm leading-[1.45] text-text2">
            Objectifs, premier repas, première séance : vous avez toutes les bases.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 bg-transparent"
          onClick={() => setCelebration('closed')}
          aria-label="Fermer"
        >
          <X className="size-4" aria-hidden />
        </Button>
      </section>
    )
  }

  if (display !== 'checklist') return null

  const doneCount = steps.filter((step) => step.done).length

  return (
    <section
      className="flex flex-col gap-1 rounded-[20px] bg-surface p-5 animate-in fade-in slide-in-from-bottom-2 duration-500 motion-reduce:animate-none"
      aria-labelledby="home-first-steps-title"
      data-testid="home-first-steps"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="home-first-steps-title" className="m-0 text-base font-bold">
            Premiers pas
          </h2>
          <p className="m-0 text-sm text-text2">
            {doneCount === 0
              ? 'Trois étapes pour bien démarrer avec RCoach.'
              : remainingStepsLabel(steps.length - doneCount, steps.length)}
          </p>
        </div>
        <Button
          variant="ghost"
          className="h-11 shrink-0 px-3 text-sm font-semibold"
          onClick={tip.dismiss}
          aria-label="Masquer les premiers pas"
        >
          Masquer
        </Button>
      </div>
      <NextStepsList
        steps={steps}
        linked
        tone="surface2"
        className="mt-3"
        testId="home-first-steps-list"
      />
    </section>
  )
}
