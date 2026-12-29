import { useEffect, useRef } from 'react'

import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useActiveWorkoutStore, type ActiveSet } from '@/lib/workout/active-store'
import { buildEmomSlots, getSlotExerciseIndices, getSlotForMinute } from '@/lib/workout/emom-circuit'
import { getExerciseTrackingKind } from '@/lib/workout/exercise-tracking'
import { setAnnouncement, spokenName, spokenPrescription } from '@/lib/workout/set-announcement'
import { speak, stopSpeaking } from '@/lib/workout/voice'
import { buildCircuitSteps, findNextStepIndexAfter, getExerciseInstanceDisplayName } from '@/lib/workout/workout-circuit'

/** Laisse finir le bip de fin de repos. */
const AFTER_BEEP_MS = 500

type Props = {
  enabled: boolean
  /** Exercice choisi à la main dans la vue simplifiée, sinon l'étape suivante de la séance. */
  step?: { exerciseIndex: number; setIndex: number } | null
}

/** Annonce la série à faire quand elle commence, dans les deux vues. Muet pendant repos et maintien. */
export function SetAnnouncer({ enabled, step: chosen }: Props) {
  const exercises = useActiveWorkoutStore((state) => state.exercises)
  const lastCompletedStep = useActiveWorkoutStore((state) => state.lastCompletedStep)
  const busy = useActiveWorkoutStore((state) => state.isResting || state.isHolding)
  const emom = useActiveWorkoutStore((state) => (state.sessionMode === 'emom' ? state.emom : null))
  const locale = useExerciseLocale()
  const spokenExercise = useRef<number | null>(null)

  let key: string | null = null
  let text = ''
  let exerciseIndex: number | null = null
  if (emom) {
    if (emom.phase === 'minute') {
      const names = getSlotExerciseIndices(getSlotForMinute(buildEmomSlots(exercises), emom.currentMinuteIndex)).map((index) => {
        const { targetReps, targetWeightKg } = exercises[index]!
        const target = spokenPrescription({ setIndex: 0, setType: 'normal', reps: targetReps ?? null, weightKg: targetWeightKg ?? null } as ActiveSet, 'weighted')
        return [spokenName(getExerciseInstanceDisplayName(exercises, index, locale)), target].filter(Boolean).join(', ')
      })
      key = `minute-${emom.currentMinuteIndex}`
      text = `Minute ${emom.currentMinuteIndex + 1}, ${names.join(', puis ')} !`
    }
  } else {
    const steps = buildCircuitSteps(exercises)
    const next = findNextStepIndexAfter(steps, exercises, lastCompletedStep)
    const step = chosen !== undefined ? chosen : next != null ? steps[next] : null
    const exercise = step ? exercises[step.exerciseIndex] : undefined
    const set = step ? exercise?.sets[step.setIndex] : undefined
    if (step && exercise && set) {
      exerciseIndex = step.exerciseIndex
      key = `${step.exerciseIndex}-${step.setIndex}`
      text = setAnnouncement({
        name: getExerciseInstanceDisplayName(exercises, step.exerciseIndex, locale),
        set,
        kind: getExerciseTrackingKind({ name: exercise.exerciseName, equipment: exercise.equipment ?? null, tracking_mode: exercise.trackingMode }),
        setCount: exercise.sets.length,
        sameExercise: spokenExercise.current === step.exerciseIndex,
      })
    }
  }

  const latest = useRef(text)
  useEffect(() => {
    latest.current = text
  })

  // Le texte n'est pas une dépendance : corriger un chiffre ne relance pas l'annonce.
  useEffect(() => {
    if (!enabled || busy || !key) return
    const timer = window.setTimeout(() => {
      speak(latest.current)
      spokenExercise.current = exerciseIndex
    }, AFTER_BEEP_MS)
    return () => window.clearTimeout(timer)
  }, [enabled, busy, key, exerciseIndex])

  // Série validée, annonces coupées ou écran quitté : la voix se tait.
  useEffect(() => {
    if (!enabled || busy) stopSpeaking()
  }, [enabled, busy])
  useEffect(() => stopSpeaking, [])

  return null
}
