import type { ReactNode } from 'react'

import { BigNumbers, clock, FigureStage, PanelButton, SimpleHeader, TimerPanel } from '@/components/workout/simple/SimpleParts'
import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { buildEmomSlots, getSlotExerciseIndices, getSlotForMinute } from '@/lib/workout/emom-circuit'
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

  const seconds = countdown ? (emom.countdownSecondsLeft ?? 0) : complete ? 0 : emom.secondsLeftInMinute
  const minute = Math.min(emom.currentMinuteIndex + 1, emom.totalMinutes)

  return (
    <div className="simple-screen">
      <FigureStage key={indices.join('-')} exercise={only} name={only ? getExerciseInstanceDisplayName(exercises, indices[0]!, locale) : ''}>
        <SimpleHeader label={`Minute ${minute} sur ${emom.totalMinutes}`} ratios={[complete ? 1 : emom.currentMinuteIndex / emom.totalMinutes]} menu={menu} />
      </FigureStage>
      <div className="space-y-4 px-5 py-4">
        {indices.map((index) => {
          const exercise = exercises[index]!
          return (
            <section key={exercise.lineKey ?? index}>
              <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.02em]">{getExerciseInstanceDisplayName(exercises, index, locale)}</h1>
              <div className="mt-2">
                <BigNumbers
                  compact
                  items={[
                    ...(exercise.targetWeightKg ? [{ value: String(exercise.targetWeightKg).replace('.', ','), unit: 'kg' }] : []),
                    ...(exercise.targetReps != null ? [{ value: String(exercise.targetReps), unit: 'reps' }] : []),
                  ]}
                />
              </div>
            </section>
          )
        })}
      </div>
      <TimerPanel
        tone={logged || complete ? 'rest' : 'work'}
        label="Chrono de la minute"
        title={complete ? 'Terminé' : countdown ? 'Préparez-vous' : logged ? 'Soufflez' : 'Allez !'}
        value={countdown ? String(seconds) : clock(seconds)}
        ratio={countdown ? 1 : seconds / emom.intervalSeconds}
      >
        <PanelButton disabled={countdown || (logged && !complete)} onClick={() => (complete ? onFinish() : void logEmomMinute())}>
          {complete ? 'Terminer la séance' : logged ? 'Minute faite' : 'J’ai fini cette minute'}
        </PanelButton>
      </TimerPanel>
    </div>
  )
}
