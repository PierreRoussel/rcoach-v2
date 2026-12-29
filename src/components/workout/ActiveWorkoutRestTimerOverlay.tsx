import { useMemo } from 'react'

import { RestTimerBar } from '@/components/workout/RestTimerBar'
import { clock, PanelButton, TimerPanel } from '@/components/workout/simple/SimpleParts'
import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useTimerAnnouncement } from '@/hooks/useTimerAnnouncement'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import {
  buildCircuitSteps,
  findNextStepIndexAfter,
  getStepLabel,
} from '@/lib/workout/workout-circuit'

export function ActiveWorkoutRestTimerOverlay({ ring = false }: { ring?: boolean }) {
  const isResting = useActiveWorkoutStore((state) => state.isResting)
  const restSecondsLeft = useActiveWorkoutStore((state) => state.restSecondsLeft)
  const restTargetSeconds = useActiveWorkoutStore((state) => state.restTargetSeconds)
  const exercises = useActiveWorkoutStore((state) => state.exercises)
  const lastCompletedStep = useActiveWorkoutStore((state) => state.lastCompletedStep)
  const adjustRest = useActiveWorkoutStore((state) => state.adjustRest)
  const skipRest = useActiveWorkoutStore((state) => state.skipRest)
  const exerciseLocale = useExerciseLocale()

  const nextStepLabel = useMemo(() => {
    const steps = buildCircuitSteps(exercises)
    const nextIndex = findNextStepIndexAfter(steps, exercises, lastCompletedStep)
    return getStepLabel(
      exercises,
      nextIndex != null ? steps[nextIndex] ?? null : null,
      exerciseLocale,
    )
  }, [exercises, exerciseLocale, lastCompletedStep])

  const announcement = useTimerAnnouncement({
    kind: 'rest',
    active: isResting,
    secondsLeft: restSecondsLeft,
    targetSeconds: restTargetSeconds,
    nextStepLabel,
  })

  return (
    <>
      {/* Région toujours montée : annonce les paliers puis la fin du repos. */}
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
      {isResting && ring ? (
        <TimerPanel
          tone="rest"
          label="Temps de repos"
          title="Repos"
          value={clock(restSecondsLeft)}
          ratio={restTargetSeconds > 0 ? restSecondsLeft / restTargetSeconds : 0}
        >
          <PanelButton round aria-label="Retirer 15 secondes" onClick={() => adjustRest(-15)}>−15</PanelButton>
          <PanelButton aria-label="Passer le repos" onClick={() => skipRest()}>Passer</PanelButton>
          <PanelButton round aria-label="Ajouter 15 secondes" onClick={() => adjustRest(15)}>+15</PanelButton>
        </TimerPanel>
      ) : isResting ? (
        <RestTimerBar
          restSecondsLeft={restSecondsLeft}
          restTargetSeconds={restTargetSeconds}
          nextStepLabel={nextStepLabel}
          onAdjust={adjustRest}
          onSkip={() => skipRest()}
        />
      ) : null}
    </>
  )
}
