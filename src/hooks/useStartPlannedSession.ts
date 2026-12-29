import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

import {
  DEFAULT_GLOBAL_REST_SECONDS,
  templateToDraft,
} from '@/hooks/useWorkoutTemplates'
import { GET_WORKOUT_TEMPLATE } from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'
import { applyPlannedLoads, matchPlannedLines } from '@/lib/schedule/planned-loads'
import { remapPlannedLoads } from '@/lib/schedule/planned-loads-remap'
import {
  useStartPrescribedSession,
  type PreparedSession,
  type StartSessionOptions,
} from '@/hooks/useStartPrescribedSession'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'
import { summarizePrescribedSets } from '@/lib/workout/prescription-deviation'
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

  /** `null` : séance sans modèle, démarrée vide. */
  async function preparePlannedSession(occurrence: ScheduleOccurrence): Promise<PreparedSession | null> {
    if (occurrence.coachProgram) {
      return prescribed.preparePrescribedSession(
        occurrence.coachProgram.program,
        occurrence.coachProgram.session,
      )
    }
    if (!occurrence.workoutTemplateId) return null

    const data = await graphqlRequestWithLineEquipmentFallback<{
      workout_templates_by_pk: Parameters<typeof templateToDraft>[0] | null
    }>(nhost, GET_WORKOUT_TEMPLATE, { id: occurrence.workoutTemplateId })
    const template = data.workout_templates_by_pk
    if (!template) return null

    const draft = templateToDraft(template)
    // Charges fixées pour cette date (EMOM : pas de séries, rien à appliquer).
    const plannedLoads =
      draft.sessionMode === 'emom' ? null : remapPlannedLoads(occurrence.plannedLoads)
    const plannedLines = matchPlannedLines(draft.exercises, plannedLoads)
    const exercises = applyPlannedLoads(draft.exercises, plannedLoads)
    return {
      title:
        occurrence.title ||
        occurrence.workoutTemplateName ||
        template.name ||
        'Séance planifiée',
      lines: templateExercisesToActive(exercises, draft.sessionMode).map((line, index) => {
        const planned = plannedLines[index]
        return planned
          ? { ...line, prescribedSummary: summarizePrescribedSets(planned.sets) || null }
          : line
      }),
      defaultRestSeconds: DEFAULT_GLOBAL_REST_SECONDS,
      templateId: occurrence.workoutTemplateId,
      options: {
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
    }
  }

  async function startPlannedSession(
    occurrence: ScheduleOccurrence,
    { level = 'planned', prepared }: StartSessionOptions = {},
  ) {
    if (occurrence.coachProgram) {
      // P1-04 : séance du plan coach — démarrée depuis son snapshot, liée au programme.
      await prescribed.startPrescribedSession(
        occurrence.coachProgram.program,
        occurrence.coachProgram.session,
        { level, prepared },
      )
      return
    }
    if (!(await confirmReplaceActiveWorkout())) return
    setIsStarting(true)

    try {
      const ready = prepared ?? (await preparePlannedSession(occurrence))
      if (ready) {
        await startWorkoutFromTemplate(ready.title, ready.lines, ready.defaultRestSeconds, ready.templateId, {
          ...ready.options,
          sessionLevel: level,
        })
      } else {
        await startWorkout(
          occurrence.title || occurrence.workoutTemplateName || 'Séance planifiée',
        )
      }
      await navigate({ to: '/app/workout/active' })
    } finally {
      setIsStarting(false)
    }
  }

  return { startPlannedSession, preparePlannedSession, isStarting: isStarting || prescribed.isStarting }
}
