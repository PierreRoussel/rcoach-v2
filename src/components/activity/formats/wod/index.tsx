import { lazy, Suspense } from 'react'

import type { ActivityFormatDefinition, FieldsProps, SetupProps } from '@/components/activity/formats/contract'
import { Live, LiveAction } from '@/components/activity/formats/wod/live'
import { buildWodResult, wodFieldsError, wodScore, wodSummary } from '@/components/activity/formats/wod/logic'
import { defaultPlan, planError, planLabel, readPlan } from '@/components/activity/formats/wod/plan'
import { Headline, Recap } from '@/components/activity/formats/wod/recap'
import { WodImprint } from '@/components/activity/formats/wod/WodImprint'

// La saisie ne sert qu'avant et après : elle ne pèse pas sur l'écran en direct.
const LazySetup = lazy(() => import('@/components/activity/formats/wod/setup'))
const LazyFields = lazy(() => import('@/components/activity/formats/wod/fields'))

function Setup(props: SetupProps) {
  return (
    <Suspense fallback={null}>
      <LazySetup {...props} />
    </Suspense>
  )
}

function Fields(props: FieldsProps) {
  return (
    <Suspense fallback={null}>
      <LazyFields {...props} />
    </Suspense>
  )
}

const COUNTDOWN_SECONDS = 10

export const wodFormat: ActivityFormatDefinition = {
  format: 'wod',
  color: 'var(--flame)',
  Setup,
  defaultSetup: defaultPlan,
  setupError: (setup) => planError(readPlan(setup)),
  countdownSeconds: () => COUNTDOWN_SECONDS,
  externalStart: (setup) => {
    const plan = readPlan(setup)
    if (plan.type !== 'emom') return null
    return {
      label: 'Ouvrir l’EMOM',
      run: async () => {
        const { useActiveWorkoutStore } = await import('@/lib/workout/active-store')
        await useActiveWorkoutStore.getState().startWorkout(planLabel(plan), {
          sessionMode: 'emom',
          emom: {
            totalMinutes: plan.minutes,
            intervalSeconds: plan.interval,
            countdownSeconds: COUNTDOWN_SECONDS,
          },
        })
        return '/app/workout/active'
      },
    }
  },
  Live,
  LiveAction,
  Fields,
  fieldsError: wodFieldsError,
  Imprint: WodImprint,
  Headline,
  Recap,
  buildResult: buildWodResult,
  summary: wodSummary,
  stats: (activity) => {
    const { reps } = wodScore(activity)
    return reps === null ? [] : [{ label: 'Reps', value: reps.toLocaleString('fr-FR') }]
  },
}
