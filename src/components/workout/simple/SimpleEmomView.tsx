import { Check } from 'lucide-react'
import type { ReactNode } from 'react'

import { ExerciseBodyMap } from '@/components/workout/ExerciseBodyMap'
import { ExerciseStepIllustration } from '@/components/workout/ExerciseStepIllustration'
import { Button } from '@/components/ui/button'
import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { buildEmomSlots, formatEmomSecondsLeft, getSlotExerciseIndices, getSlotForMinute } from '@/lib/workout/emom-circuit'
import { getExerciseIllustration } from '@/lib/workout/exercise-illustrations'
import { SAFE_AREA_BOTTOM } from '@/lib/workout/fab-layout'
import { getExerciseInstanceDisplayName } from '@/lib/workout/workout-circuit'

/** Vue simplifiée d'un EMOM : le chrono, l'exercice de la minute, un bouton. */
export function SimpleEmomView({ menu, onFinish }: { menu: ReactNode; onFinish: () => void }) {
  const exercises = useActiveWorkoutStore((state) => state.exercises)
  const emom = useActiveWorkoutStore((state) => state.emom)
  const logEmomMinute = useActiveWorkoutStore((state) => state.logEmomMinute)
  const locale = useExerciseLocale()
  if (!emom) return null

  const complete = emom.phase === 'complete'
  const countdown = emom.phase === 'countdown'
  const indices = getSlotExerciseIndices(getSlotForMinute(buildEmomSlots(exercises), emom.currentMinuteIndex))
  const logged = Boolean(emom.minuteLogs[emom.currentMinuteIndex])
  const only = indices.length === 1 ? exercises[indices[0]!] : undefined
  const illustration = only ? getExerciseIllustration(only.exerciseName, only.equipment) : null

  return (
    <div className="flex flex-col gap-3 pb-32">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-semibold text-text2">
            Minute {Math.min(emom.currentMinuteIndex + 1, emom.totalMinutes)} sur {emom.totalMinutes}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface2" aria-hidden>
            <span className="block h-full bg-accent-ui" style={{ width: `${(emom.currentMinuteIndex / emom.totalMinutes) * 100}%` }} />
          </div>
        </div>
        {menu}
      </div>
      <p className="py-1 text-center text-7xl font-bold leading-none tracking-[-0.03em] tabular-nums text-brand-accent">
        {countdown ? emom.countdownSecondsLeft : complete ? '0:00' : formatEmomSecondsLeft(emom.secondsLeftInMinute)}
      </p>
      {only ? (
        <div className="simple-workout-figure flex items-center justify-center overflow-hidden rounded-[20px] bg-muted">
          <div className={illustration?.wide ? 'simple-workout-figure--wide w-full' : 'w-full'}>
            {illustration ? (
              <ExerciseStepIllustration illustration={illustration} exerciseName={getExerciseInstanceDisplayName(exercises, indices[0]!, locale)} />
            ) : (
              <ExerciseBodyMap muscleGroup={only.muscleGroup} secondaryMuscleGroups={only.secondaryMuscleGroups} />
            )}
          </div>
        </div>
      ) : null}
      {indices.map((index) => {
        const exercise = exercises[index]!
        return (
          <section key={exercise.lineKey ?? index} className="rounded-[20px] bg-surface px-5 py-4">
            <h1 className="text-xl font-bold leading-tight">{getExerciseInstanceDisplayName(exercises, index, locale)}</h1>
            <div className="mt-2 flex items-baseline gap-5 text-4xl font-bold leading-none tabular-nums">
              {exercise.targetReps != null ? <p>{exercise.targetReps}<span className="ml-1.5 text-lg font-semibold text-text2">reps</span></p> : null}
              {exercise.targetWeightKg ? <p>{String(exercise.targetWeightKg).replace('.', ',')}<span className="ml-1.5 text-lg font-semibold text-text2">kg</span></p> : null}
            </div>
          </section>
        )
      })}
      <div className="fixed inset-x-0 bottom-0 z-30">
        <div className="mx-auto max-w-lg rounded-t-[20px] border-t border-line bg-surface px-5 pt-3.5" style={{ paddingBottom: `calc(20px + ${SAFE_AREA_BOTTOM})` }}>
          <Button type="button" variant="pill" className="w-full" disabled={countdown || (logged && !complete)} onClick={() => (complete ? onFinish() : void logEmomMinute())}>
            <Check className="size-5" strokeWidth={2.5} aria-hidden />
            {complete ? 'Terminer la séance' : countdown ? 'Préparez-vous' : logged ? 'Minute faite' : 'J’ai fini cette minute'}
          </Button>
        </div>
      </div>
    </div>
  )
}
