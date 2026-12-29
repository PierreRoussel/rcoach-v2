import { HoldTimerBar } from '@/components/workout/HoldTimerBar'
import { clock, PanelButton, TimerPanel } from '@/components/workout/simple/SimpleParts'
import { useExerciseDisplayName } from '@/hooks/useExerciseDisplayName'
import { useTimerAnnouncement } from '@/hooks/useTimerAnnouncement'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

export function ActiveWorkoutHoldTimerOverlay({ ring = false }: { ring?: boolean }) {
  const isHolding = useActiveWorkoutStore((state) => state.isHolding)
  const holdSecondsLeft = useActiveWorkoutStore((state) => state.holdSecondsLeft)
  const holdTargetSeconds = useActiveWorkoutStore((state) => state.holdTargetSeconds)
  const holdingStep = useActiveWorkoutStore((state) => state.holdingStep)
  const exercises = useActiveWorkoutStore((state) => state.exercises)
  const stopHold = useActiveWorkoutStore((state) => state.stopHold)

  const holdingExercise =
    holdingStep != null ? exercises[holdingStep.exerciseIndex] ?? null : null
  const holdDisplayName = useExerciseDisplayName(
    holdingExercise?.exerciseName,
    holdingExercise?.exerciseNameFr,
    holdingExercise?.exerciseId,
  )
  const holdExerciseLabel = holdingExercise
    ? `${holdDisplayName} — série ${(holdingStep?.setIndex ?? 0) + 1}`
    : null

  const announcement = useTimerAnnouncement({
    kind: 'hold',
    active: isHolding,
    secondsLeft: holdSecondsLeft,
    targetSeconds: holdTargetSeconds,
  })

  return (
    <>
      {/* Région toujours montée : annonce les paliers puis la fin du maintien. */}
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
      {isHolding && ring ? (
        <TimerPanel
          tone="work"
          label="Temps de maintien"
          title="Tenez"
          value={clock(holdSecondsLeft)}
          ratio={holdTargetSeconds > 0 ? holdSecondsLeft / holdTargetSeconds : 0}
        >
          <PanelButton onClick={() => void stopHold()}>Stop</PanelButton>
        </TimerPanel>
      ) : isHolding ? (
        <HoldTimerBar
          holdSecondsLeft={holdSecondsLeft}
          holdTargetSeconds={holdTargetSeconds}
          exerciseLabel={holdExerciseLabel}
          onStop={() => void stopHold()}
        />
      ) : null}
    </>
  )
}
