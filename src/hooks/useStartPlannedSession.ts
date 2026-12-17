import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

import {
  DEFAULT_GLOBAL_REST_SECONDS,
  templateToDraft,
} from '@/hooks/useWorkoutTemplates'
import { GET_WORKOUT_TEMPLATE } from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'
import { useStartPrescribedSession } from '@/hooks/useStartPrescribedSession'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'
import { DEFAULT_EMOM_COUNTDOWN_SECONDS } from '@/lib/workout/emom-store'

export function useStartPlannedSession() {
  const { nhost } = useAuth()
  const navigate = useNavigate()
  const startWorkout = useActiveWorkoutStore((state) => state.startWorkout)
  const startWorkoutFromTemplate = useActiveWorkoutStore(
    (state) => state.startWorkoutFromTemplate,
  )
  const [isStarting, setIsStarting] = useState(false)
  const prescribed = useStartPrescribedSession()

  async function startPlannedSession(occurrence: ScheduleOccurrence) {
    if (occurrence.coachProgram) {
      // P1-04 : séance du plan coach — démarrée depuis son snapshot, liée au programme.
      await prescribed.startPrescribedSession(
        occurrence.coachProgram.program,
        occurrence.coachProgram.session,
      )
      return
    }
    if (!(await confirmReplaceActiveWorkout())) return
    setIsStarting(true)

    try {
      if (!occurrence.workoutTemplateId) {
        await startWorkout(
          occurrence.title || occurrence.workoutTemplateName || 'Séance planifiée',
        )
        await navigate({ to: '/app/workout/active' })
        return
      }

      const data = await graphqlRequestWithLineEquipmentFallback<{
        workout_templates_by_pk: Parameters<typeof templateToDraft>[0] | null
      }>(nhost, GET_WORKOUT_TEMPLATE, { id: occurrence.workoutTemplateId })

      const template = data.workout_templates_by_pk

      if (!template) {
        await startWorkout(
          occurrence.title || occurrence.workoutTemplateName || 'Séance planifiée',
        )
        await navigate({ to: '/app/workout/active' })
        return
      }

      const draft = templateToDraft(template)
      await startWorkoutFromTemplate(
        occurrence.title ||
          occurrence.workoutTemplateName ||
          template.name ||
          'Séance planifiée',
        templateExercisesToActive(draft.exercises, draft.sessionMode),
        DEFAULT_GLOBAL_REST_SECONDS,
        occurrence.workoutTemplateId,
        {
          sessionMode: draft.sessionMode,
          emom:
            draft.sessionMode === 'emom'
              ? {
                  intervalSeconds: draft.emomIntervalSeconds,
                  totalMinutes: draft.emomTotalMinutes,
                  countdownSeconds: DEFAULT_EMOM_COUNTDOWN_SECONDS,
                }
              : undefined,
        },
      )
      await navigate({ to: '/app/workout/active' })
    } finally {
      setIsStarting(false)
    }
  }

  return { startPlannedSession, isStarting: isStarting || prescribed.isStarting }
}
